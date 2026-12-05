import { describe, expect, it } from 'vitest'
import { computeStandings, tallyMatches, type StandingsMatch } from './compute'

const teams = [
  { id: 'a', name: 'Alpha' },
  { id: 'b', name: 'Bravo' },
  { id: 'c', name: 'Charlie' },
]

function match(overrides: Partial<StandingsMatch>): StandingsMatch {
  return {
    id: crypto.randomUUID(),
    stage: 'regular',
    team_a_id: 'a',
    team_b_id: 'b',
    team_a_score: 2,
    team_b_score: 0,
    winner_team_id: 'a',
    maps: [],
    ...overrides,
  }
}

function adjustment(teamId: string, extra: Record<string, unknown> = {}) {
  return {
    team_id: teamId,
    wins: 0,
    losses: 0,
    map_wins: 0,
    map_losses: 0,
    round_diff: 0,
    points: 0,
    rank_override: null,
    ...extra,
  }
}

describe('tallyMatches', () => {
  it('scores series, maps, rounds and points', () => {
    const lines = tallyMatches([
      match({
        team_a_score: 2,
        team_b_score: 1,
        maps: [
          { team_a_rounds: 13, team_b_rounds: 7 },
          { team_a_rounds: 10, team_b_rounds: 13 },
          { team_a_rounds: 13, team_b_rounds: 11 },
        ],
      }),
    ])
    expect(lines.get('a')).toMatchObject({
      matches_played: 1,
      wins: 1,
      losses: 0,
      map_wins: 2,
      map_losses: 1,
      round_diff: 5,
      points: 3,
    })
    expect(lines.get('b')).toMatchObject({ wins: 0, losses: 1, round_diff: -5, points: 0 })
  })

  it('skips voided maps and non-regular stages, but counts unfiled matches', () => {
    const lines = tallyMatches([
      match({ maps: [{ team_a_rounds: 13, team_b_rounds: 0, is_voided: true }] }),
      match({ stage: 'playoffs' }),
      match({ stage: null, team_a_id: 'c', team_b_id: 'b', winner_team_id: 'c' }),
    ])
    expect(lines.get('a')).toMatchObject({ matches_played: 1, round_diff: 0 })
    expect(lines.get('c')).toMatchObject({ wins: 1 })
  })
})

describe('out-of-group games', () => {
  it('count for points and their own W–L only', () => {
    const lines = tallyMatches(
      [
        match({}),
        match({
          out_of_group: true,
          maps: [{ team_a_rounds: 13, team_b_rounds: 0 }],
        }),
      ],
      { awardPoints: false }
    )
    const inGroupOnly = tallyMatches([match({})], { awardPoints: false }).get('a')!
    expect(lines.get('a')).toEqual({ ...inGroupOnly, oog_wins: 1, oog_points: 1, points: 2 })
    expect(lines.get('b')).toMatchObject({ wins: 0, losses: 1, oog_losses: 1, round_diff: 0 })
  })

  const five = ['a1', 'a2', 'a3', 'a4', 'a5'].map((id) => ({ id, name: id, group: 'A' }))
  const grouped = [
    ...five,
    { id: 'b1', name: 'b1', group: 'B' },
    { id: 'b2', name: 'b2', group: 'B' },
    { id: 'b3', name: 'b3', group: 'B' },
  ]
  // Week of Mon 2026-11-02: A settles as a1 > a2 > a3 > a4 > a5.
  const week1 = [
    ['a1', 'a2'],
    ['a1', 'a3'],
    ['a1', 'a4'],
    ['a2', 'a3'],
    ['a2', 'a4'],
    ['a3', 'a4'],
    ['a4', 'a5'],
  ].map(([w, l]) =>
    match({ at: '2026-11-03T20:00:00Z', team_a_id: w, team_b_id: l, winner_team_id: w })
  )
  const oog = (id: string, w: string, l: string, at: string | null) =>
    match({ id, at, out_of_group: true, team_a_id: w, team_b_id: l, winner_team_id: w })
  const rivals = { awardPoints: false }

  it('are worth 1.5 against a team in its group’s top 4 at the start of the week', () => {
    const rows = computeStandings(
      grouped,
      [
        ...week1,
        oog('top', 'b1', 'a4', '2026-11-10T20:00:00Z'),
        oog('bottom', 'b2', 'a5', '2026-11-10T20:00:00Z'),
        oog('undated', 'b3', 'a1', null),
      ],
      [],
      rivals
    )
    const by = new Map(rows.map((r) => [r.team_id, r]))
    expect(by.get('b1')).toMatchObject({ oog_wins: 1, oog_points: 1.5, points: 1.5 })
    expect(by.get('b2')).toMatchObject({ oog_points: 1, points: 1 })
    expect(by.get('b3')).toMatchObject({ oog_points: 1 })
  })

  it('judge the top 4 on the table before the week, not results within it', () => {
    // a5 beats a4 twice in the week of the out-of-group game: a5 is still 5th
    // for that week's game.
    const sameWeek = [1, 2].map(() =>
      match({ at: '2026-11-10T18:00:00Z', team_a_id: 'a5', team_b_id: 'a4', winner_team_id: 'a5' })
    )
    const rows = computeStandings(
      grouped,
      [...week1, ...sameWeek, oog('x', 'b1', 'a5', '2026-11-11T20:00:00Z')],
      [],
      rivals
    )
    expect(rows.find((r) => r.team_id === 'b1')!.oog_points).toBe(1)
  })

  it('rank on whole points: a half point only counts once it makes one', () => {
    const rows = computeStandings(
      grouped,
      [
        ...week1,
        // b1: one top-4 win (1.5). b2: one in-group win (1).
        oog('t1', 'b1', 'a1', '2026-11-10T20:00:00Z'),
        match({ team_a_id: 'b2', team_b_id: 'b3', winner_team_id: 'b2' }),
      ],
      [],
      rivals
    )
    const groupB = rows.filter((r) => r.team_id.startsWith('b'))
    // Level on 1 whole point; b2's in-group series record breaks it.
    expect(groupB.map((r) => [r.team_id, r.points])).toEqual([
      ['b2', 1],
      ['b1', 1.5],
      ['b3', 0],
    ])

    const twoTopWins = computeStandings(
      grouped,
      [
        ...week1,
        oog('t1', 'b1', 'a1', '2026-11-10T20:00:00Z'),
        oog('t2', 'b1', 'a2', '2026-11-10T21:00:00Z'),
      ],
      [],
      rivals
    )
    expect(twoTopWins.find((r) => r.team_id === 'b1')!.points).toBe(3)
  })
})

describe('computeStandings', () => {
  it('includes teams with no matches and sorts by points then map diff', () => {
    const rows = computeStandings(
      teams,
      [
        match({ team_a_id: 'a', team_b_id: 'b', team_a_score: 2, team_b_score: 1 }),
        match({ team_a_id: 'c', team_b_id: 'b', winner_team_id: 'c' }),
      ],
      []
    )
    expect(rows.map((r) => [r.team_id, r.rank])).toEqual([
      ['c', 1],
      ['a', 2],
      ['b', 3],
    ])
  })

  it('adds corrections on top of the calculated line', () => {
    const rows = computeStandings(teams, [match({})], [adjustment('b', { wins: 1, points: 2 })])
    const b = rows.find((r) => r.team_id === 'b')!
    expect(b.auto.points).toBe(0)
    expect(b).toMatchObject({ wins: 1, losses: 1, matches_played: 2, points: 5 })
    expect(b.rank).toBe(1)
  })

  it('gives Rivals seasons a point per series win', () => {
    const rows = computeStandings(
      teams,
      [
        match({ team_a_id: 'a', team_b_id: 'b' }),
        match({ team_a_id: 'c', team_b_id: 'b', winner_team_id: 'c' }),
        match({ team_a_id: 'c', team_b_id: 'a', winner_team_id: 'c' }),
      ],
      [adjustment('a', { wins: 1 })],
      { awardPoints: false }
    )
    expect(rows.map((r) => r.points)).toEqual([2, 2, 0])
    // Level on points, C beat A head to head (and is 2-0 to A's 2-1).
    expect(rows.map((r) => [r.team_id, r.wins, r.losses])).toEqual([
      ['c', 2, 0],
      ['a', 2, 1],
      ['b', 0, 2],
    ])
  })

  it('breaks map-diff ties on round diff', () => {
    const rows = computeStandings(
      teams,
      [
        // Both 1-0 and +2 map diff; A has the better round diff.
        match({
          team_a_id: 'a',
          team_b_id: 'b',
          team_a_score: 2,
          team_b_score: 0,
          maps: [
            { team_a_rounds: 13, team_b_rounds: 0 },
            { team_a_rounds: 13, team_b_rounds: 0 },
          ],
        }),
        match({
          team_a_id: 'c',
          team_b_id: 'b',
          winner_team_id: 'c',
          team_a_score: 3,
          team_b_score: 1,
          maps: [
            { team_a_rounds: 13, team_b_rounds: 11 },
            { team_a_rounds: 11, team_b_rounds: 13 },
            { team_a_rounds: 13, team_b_rounds: 11 },
            { team_a_rounds: 13, team_b_rounds: 11 },
          ],
        }),
      ],
      [],
      { awardPoints: false }
    )
    expect(rows.map((r) => r.team_id)).toEqual(['a', 'c', 'b'])
  })

  it('breaks points ties on series W–L before maps, then Buchholz', () => {
    const rows = computeStandings(
      [...teams, { id: 'd', name: 'Delta' }],
      [
        // A, C and D all on 3 points with no head-to-head among A, C and D
        // except D over C. A and D are 1-0, C is 1-1. A and D are level on
        // maps and rounds; D beat C (3 points), A beat B (0): D's Buchholz wins.
        match({ team_a_id: 'c', team_b_id: 'b', winner_team_id: 'c' }),
        match({
          team_a_id: 'd',
          team_b_id: 'c',
          winner_team_id: 'd',
          team_a_score: 2,
          team_b_score: 1,
        }),
        match({ team_a_score: 2, team_b_score: 1 }),
      ],
      []
    )
    expect(rows.map((r) => r.team_id)).toEqual(['d', 'a', 'c', 'b'])
  })

  it('puts head-to-head ahead of the series record', () => {
    const rows = computeStandings(
      [...teams, { id: 'd', name: 'Delta' }],
      [
        // A and C on 2 points; C is 2-1 to A's 2-2, but A beat C.
        match({ team_a_id: 'a', team_b_id: 'c', winner_team_id: 'a' }),
        match({ team_a_id: 'a', team_b_id: 'd', winner_team_id: 'a' }),
        match({ team_a_id: 'd', team_b_id: 'a', winner_team_id: 'd' }),
        match({ team_a_id: 'b', team_b_id: 'a', winner_team_id: 'b' }),
        match({ team_a_id: 'c', team_b_id: 'b', winner_team_id: 'c' }),
        match({ team_a_id: 'c', team_b_id: 'd', winner_team_id: 'c' }),
      ],
      [],
      { awardPoints: false }
    )
    expect(rows.slice(0, 2).map((r) => [r.team_id, r.wins, r.losses])).toEqual([
      ['a', 2, 2],
      ['c', 2, 1],
    ])
  })

  it('places pinned teams in their slot and fills around them', () => {
    const rows = computeStandings(
      teams,
      [match({})],
      [adjustment('b', { rank_override: 1 }), adjustment('c', { rank_override: 99 })]
    )
    expect(rows.map((r) => r.team_id)).toEqual(['b', 'a', 'c'])
  })
})

describe('groups', () => {
  const grouped = [
    { id: 'a', name: 'Alpha', group: 'Group A' },
    { id: 'b', name: 'Bravo', group: 'Group A' },
    { id: 'c', name: 'Charlie', group: 'Group B' },
    { id: 'd', name: 'Delta', group: 'Group B' },
  ]

  it('rank each group on its own, group by group', () => {
    const rows = computeStandings(
      grouped,
      [
        match({ team_a_id: 'b', team_b_id: 'a', winner_team_id: 'b' }),
        match({ team_a_id: 'c', team_b_id: 'd', winner_team_id: 'c' }),
      ],
      []
    )
    expect(rows.map((r) => [r.team_id, r.rank])).toEqual([
      ['b', 1],
      ['a', 2],
      ['c', 1],
      ['d', 2],
    ])
  })

  it('pin a rank within the team’s own group', () => {
    const rows = computeStandings(
      grouped,
      [match({ team_a_id: 'c', team_b_id: 'd', winner_team_id: 'c' })],
      [adjustment('d', { rank_override: 1 })]
    )
    expect(rows.filter((r) => r.rank === 1).map((r) => r.team_id)).toEqual(['a', 'd'])
  })
})
