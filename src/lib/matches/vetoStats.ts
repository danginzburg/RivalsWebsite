/**
 * A team's map tendencies, for its team page: what it picks and bans in site
 * vetoes, what opponents take away from it, and how it does on each map.
 *
 * Only finished site vetoes (matches.veto_run) count. Imported Discord logs are
 * free text naming teams by tag, so they are left out rather than guessed at.
 * Map records come from every played map, vetoed on the site or not.
 */

import { finishedVetoActions, type VetoRun, type VetoSide } from './veto'

export type TeamMapStat = {
  map: string
  /** Maps this team picked (not the decider). */
  picks: number
  bans: number
  /** Times an opponent banned this map against this team. */
  oppBans: number
  /** Times an opponent picked this map against this team. */
  oppPicks: number
  deciders: number
  wins: number
  losses: number
}

export type TeamVetoStats = {
  /** Finished site vetoes counted. */
  vetoes: number
  maps: TeamMapStat[]
  /** The side this team chose to start on, when it had the side choice. */
  sides: Record<VetoSide, number>
  /** The map this team bans first most often. */
  firstBan: { map: string; count: number } | null
}

export type VetoStatsMatch = { team_a_id: string; team_b_id: string; veto_run: unknown }

export type VetoStatsMap = {
  map_name: string | null
  team_a_rounds: number | null
  team_b_rounds: number | null
  /** The parent match's team A, to tell which score is this team's. */
  team_a_id: string
}

const isRun = (raw: unknown): raw is VetoRun =>
  !!raw &&
  typeof raw === 'object' &&
  Array.isArray((raw as VetoRun).actions) &&
  Array.isArray((raw as VetoRun).pool)

export function teamVetoStats(
  teamId: string,
  matches: VetoStatsMatch[],
  playedMaps: VetoStatsMap[]
): TeamVetoStats {
  const byKey = new Map<string, TeamMapStat>()
  const stat = (name: string) => {
    const key = name.trim().toLowerCase()
    let s = byKey.get(key)
    if (!s) {
      s = {
        map: name.trim(),
        picks: 0,
        bans: 0,
        oppBans: 0,
        oppPicks: 0,
        deciders: 0,
        wins: 0,
        losses: 0,
      }
      byKey.set(key, s)
    }
    return s
  }

  const sides: Record<VetoSide, number> = { Attacker: 0, Defender: 0 }
  const firstBans = new Map<string, number>()
  let vetoes = 0

  for (const match of matches) {
    if (match.team_a_id !== teamId && match.team_b_id !== teamId) continue
    const run = isRun(match.veto_run) ? match.veto_run : null
    const actions = finishedVetoActions(run)
    if (!actions) continue
    vetoes++
    let sawFirstBan = false
    for (const a of actions) {
      const ours = a.teamId === teamId
      if (a.kind === 'side') {
        if (ours && a.side) sides[a.side]++
        continue
      }
      const s = stat(a.map)
      if (a.kind === 'decider') s.deciders++
      else if (a.kind === 'pick') {
        if (ours) s.picks++
        else s.oppPicks++
      } else if (ours) {
        s.bans++
        if (!sawFirstBan) {
          sawFirstBan = true
          firstBans.set(s.map, (firstBans.get(s.map) ?? 0) + 1)
        }
      } else s.oppBans++
    }
  }

  for (const m of playedMaps) {
    const a = m.team_a_rounds
    const b = m.team_b_rounds
    if (!m.map_name?.trim() || a == null || b == null || a === b) continue
    const won = m.team_a_id === teamId ? a > b : b > a
    const s = stat(m.map_name)
    if (won) s.wins++
    else s.losses++
  }

  let firstBan: TeamVetoStats['firstBan'] = null
  for (const [map, count] of firstBans) {
    if (!firstBan || count > firstBan.count) firstBan = { map, count }
  }

  // Comfort picks first, then the most played, then the most avoided last.
  const maps = [...byKey.values()].sort(
    (x, y) =>
      y.picks - x.picks ||
      y.wins + y.losses - (x.wins + x.losses) ||
      x.bans - y.bans ||
      x.map.localeCompare(y.map)
  )

  return { vetoes, maps, sides, firstBan }
}
