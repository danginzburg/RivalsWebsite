/**
 * Standings arithmetic, kept free of the database so it can be tested.
 *
 * Points are not a league-wide rule: only external tournaments award them
 * (3 per series win, nothing for a loss). Rivals seasons rank on series record
 * and carry zero points. Either way ties fall to map difference, then map
 * wins, then round difference — anything subtler (head to head, an admin ruling)
 * is what `rank_override` is for.
 */

export const POINTS_PER_SERIES_WIN = 3

/**
 * Which `matches.stage` values count toward the standings. Unfiled matches
 * (null) count: most regular-season results are imported before anyone sets a
 * stage, and leaving them out silently undercounts. Kickoff, play-ins and
 * playoffs are separate events with their own brackets.
 */
export const STANDINGS_STAGES: ReadonlyArray<string | null> = ['regular', null]

/**
 * Out-of-group games (`matches.metadata.out_of_group`) count for nothing in the
 * calculated table: not the record, the maps or the rounds. They are worth
 * 1/2/3 points by where the opponent stood at the time, which is not stored,
 * so those points are entered by hand as a correction.
 */
export function isOutOfGroup(metadata: Record<string, unknown> | null | undefined): boolean {
  return metadata?.out_of_group === true
}

export type StandingsMatch = {
  id: string
  stage: string | null
  team_a_id: string
  team_b_id: string
  team_a_score: number | null
  team_b_score: number | null
  winner_team_id: string | null
  /** Left out of the table entirely; see `isOutOfGroup`. */
  out_of_group?: boolean
  maps: Array<{
    team_a_rounds: number | null
    team_b_rounds: number | null
    is_voided?: boolean | null
  }>
}

export type StandingsLine = {
  matches_played: number
  wins: number
  losses: number
  map_wins: number
  map_losses: number
  round_wins: number
  round_losses: number
  round_diff: number
  points: number
}

export type StandingsAdjustment = {
  team_id: string
  wins: number
  losses: number
  map_wins: number
  map_losses: number
  round_diff: number
  points: number
  rank_override: number | null
  note?: string | null
}

export type ComputedStandingsRow = StandingsLine & {
  team_id: string
  rank: number
  /** Straight from the matches, before any correction. */
  auto: StandingsLine
  adjustment: StandingsAdjustment | null
}

function emptyLine(): StandingsLine {
  return {
    matches_played: 0,
    wins: 0,
    losses: 0,
    map_wins: 0,
    map_losses: 0,
    round_wins: 0,
    round_losses: 0,
    round_diff: 0,
    points: 0,
  }
}

function num(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

export function countsTowardStandings(stage: string | null | undefined): boolean {
  return STANDINGS_STAGES.includes(stage ?? null)
}

/** Each team's line from the matches alone. */
export type ScoringOptions = {
  /** Award POINTS_PER_SERIES_WIN per series win. Off for Rivals seasons. */
  awardPoints: boolean
}

export function tallyMatches(
  matches: StandingsMatch[],
  { awardPoints }: ScoringOptions = { awardPoints: true }
): Map<string, StandingsLine> {
  const lines = new Map<string, StandingsLine>()
  const lineFor = (teamId: string) => {
    let line = lines.get(teamId)
    if (!line) {
      line = emptyLine()
      lines.set(teamId, line)
    }
    return line
  }

  for (const match of matches) {
    if (!countsTowardStandings(match.stage) || match.out_of_group) continue
    const a = lineFor(match.team_a_id)
    const b = lineFor(match.team_b_id)
    a.matches_played += 1
    b.matches_played += 1

    if (match.winner_team_id === match.team_a_id) {
      a.wins += 1
      b.losses += 1
    } else if (match.winner_team_id === match.team_b_id) {
      b.wins += 1
      a.losses += 1
    }

    // The series score is the map count, and is the only thing a forfeit has.
    const aMaps = num(match.team_a_score)
    const bMaps = num(match.team_b_score)
    a.map_wins += aMaps
    a.map_losses += bMaps
    b.map_wins += bMaps
    b.map_losses += aMaps

    for (const map of match.maps) {
      if (map.is_voided) continue
      const aRounds = num(map.team_a_rounds)
      const bRounds = num(map.team_b_rounds)
      a.round_wins += aRounds
      a.round_losses += bRounds
      b.round_wins += bRounds
      b.round_losses += aRounds
    }
  }

  for (const line of lines.values()) {
    line.round_diff = line.round_wins - line.round_losses
    line.points = awardPoints ? line.wins * POINTS_PER_SERIES_WIN : 0
  }
  return lines
}

function applyAdjustment(
  auto: StandingsLine,
  adj: StandingsAdjustment | null,
  { awardPoints }: ScoringOptions
): StandingsLine {
  if (!adj) return { ...auto }
  const wins = auto.wins + adj.wins
  const losses = auto.losses + adj.losses
  return {
    ...auto,
    wins,
    losses,
    // Adjusted series still have to add up, or the "played" column disagrees
    // with the W-L next to it.
    matches_played: auto.matches_played + adj.wins + adj.losses,
    map_wins: auto.map_wins + adj.map_wins,
    map_losses: auto.map_losses + adj.map_losses,
    round_diff: auto.round_diff + adj.round_diff,
    points: auto.points + (awardPoints ? adj.wins * POINTS_PER_SERIES_WIN : 0) + adj.points,
  }
}

function compareLines(
  a: { line: StandingsLine; name: string },
  b: { line: StandingsLine; name: string },
  { awardPoints }: ScoringOptions
): number {
  // Points already price the record in, so a points table goes straight to the
  // tiebreakers: a team that has played a game more is not behind for its
  // extra loss. Without points the record is the ranking.
  const record = awardPoints ? 0 : b.line.wins - a.line.wins || a.line.losses - b.line.losses
  return (
    b.line.points - a.line.points ||
    record ||
    // Tiebreakers: map differential, then raw map wins, then round differential.
    b.line.map_wins - b.line.map_losses - (a.line.map_wins - a.line.map_losses) ||
    b.line.map_wins - a.line.map_wins ||
    b.line.round_diff - a.line.round_diff ||
    a.name.localeCompare(b.name)
  )
}

/**
 * The full table: every team in `teams` gets a row, played or not, with
 * corrections applied and ranks assigned. Callers leave disbanded teams out of
 * `teams`; their matches still count for the opponents who played them.
 *
 * Pinned teams take their `rank_override` slot (clamped to the table size;
 * when two pin the same slot the better record keeps it and the other moves
 * down); everyone else fills the remaining slots in sort order.
 *
 * A season split into groups ranks each group on its own (see
 * `$lib/seasons/groups`): ranks restart at 1 in every group, and a pinned rank
 * is a slot in the team's own group. Rows come back group by group, in order of
 * each group's first team in `teams`.
 */
export function computeStandings(
  teams: Array<{ id: string; name: string; group?: string | null }>,
  matches: StandingsMatch[],
  adjustments: StandingsAdjustment[],
  scoring: ScoringOptions = { awardPoints: true }
): ComputedStandingsRow[] {
  const tallies = tallyMatches(matches, scoring)
  const adjByTeam = new Map(adjustments.map((adj) => [adj.team_id, adj]))

  const entries = teams.map((team) => {
    const auto = tallies.get(team.id) ?? emptyLine()
    const adjustment = adjByTeam.get(team.id) ?? null
    return {
      team,
      name: team.name,
      auto,
      adjustment,
      line: applyAdjustment(auto, adjustment, scoring),
    }
  })
  entries.sort((a, b) => compareLines(a, b, scoring))

  const byGroup = new Map<string, typeof entries>()
  for (const team of teams) byGroup.set(team.group ?? '', [])
  for (const entry of entries) byGroup.get(entry.team.group ?? '')!.push(entry)
  return [...byGroup.values()].flatMap((group) => rankTable(group))
}

/** Assign ranks 1..n to entries already in sort order, honouring pins. */
function rankTable<
  E extends {
    team: { id: string }
    auto: StandingsLine
    line: StandingsLine
    adjustment: StandingsAdjustment | null
  },
>(entries: E[]): ComputedStandingsRow[] {
  const size = entries.length
  const slots: Array<(typeof entries)[number] | null> = new Array(size).fill(null)
  const pinned = entries.filter((e) => e.adjustment?.rank_override)
  const floating = entries.filter((e) => !e.adjustment?.rank_override)

  for (const entry of pinned) {
    let slot = Math.min(entry.adjustment!.rank_override!, size) - 1
    while (slot < size && slots[slot]) slot += 1
    if (slot >= size) {
      // Every slot from the pin down is taken; settle for the first free one.
      slot = slots.findIndex((s) => s === null)
    }
    slots[slot] = entry
  }
  let next = 0
  for (const entry of floating) {
    while (slots[next]) next += 1
    slots[next] = entry
  }

  return slots.map((entry, index) => ({
    team_id: entry!.team.id,
    rank: index + 1,
    ...entry!.line,
    auto: entry!.auto,
    adjustment: entry!.adjustment,
  }))
}
