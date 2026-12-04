import { describe, expect, it } from 'vitest'
import type { VetoActionRow, VetoRun } from './veto'
import { teamVetoStats } from './vetoStats'

const POOL = ['Haven', 'Corrode', 'Breeze', 'Split', 'Abyss', 'Pearl', 'Bind']

const row = (
  order: number,
  kind: VetoActionRow['kind'],
  teamId: string,
  map: string,
  side: VetoActionRow['side'] = null
): VetoActionRow => ({ order, kind, teamId, map, side, byAdmin: false, auto: kind === 'decider' })

/** A finished BO3: a bans Haven, b bans Corrode, a picks Breeze, b picks Split… */
const bo3Actions = (a: string, b: string): VetoActionRow[] => [
  row(0, 'ban', a, 'Haven'),
  row(1, 'ban', b, 'Corrode'),
  row(2, 'pick', a, 'Breeze'),
  row(3, 'side', b, 'Breeze', 'Defender'),
  row(4, 'pick', b, 'Split'),
  row(5, 'side', a, 'Split', 'Attacker'),
  row(6, 'ban', a, 'Abyss'),
  row(7, 'ban', b, 'Pearl'),
  row(8, 'decider', b, 'Bind'),
  row(9, 'side', a, 'Bind', 'Attacker'),
]

const run = (a: string, b: string, actions = bo3Actions(a, b)): VetoRun => ({
  runId: 'r',
  bestOf: 3,
  pool: POOL,
  teamAId: a,
  teamBId: b,
  flippedAt: '2026-12-01T00:00:00Z',
  actions,
})

describe('teamVetoStats', () => {
  it('counts picks, bans, opponent moves and side choices from finished vetoes', () => {
    const stats = teamVetoStats(
      't',
      [
        { team_a_id: 't', team_b_id: 'x', veto_run: run('t', 'x') },
        { team_a_id: 'y', team_b_id: 't', veto_run: run('y', 't') },
      ],
      []
    )
    expect(stats.vetoes).toBe(2)
    const haven = stats.maps.find((m) => m.map === 'Haven')!
    expect(haven).toMatchObject({ bans: 1, oppBans: 1 })
    const breeze = stats.maps.find((m) => m.map === 'Breeze')!
    expect(breeze).toMatchObject({ picks: 1, oppPicks: 1 })
    expect(stats.maps.find((m) => m.map === 'Bind')!.deciders).toBe(2)
    // As team A: Attacker twice. As team B: Defender once.
    expect(stats.sides).toEqual({ Attacker: 2, Defender: 1 })
    expect(stats.firstBan).toEqual({ map: 'Haven', count: 1 })
  })

  it('skips unfinished runs and matches the team is not in', () => {
    const partial = run('t', 'x', bo3Actions('t', 'x').slice(0, 4))
    const stats = teamVetoStats(
      't',
      [
        { team_a_id: 't', team_b_id: 'x', veto_run: partial },
        { team_a_id: 'x', team_b_id: 'y', veto_run: run('x', 'y') },
        { team_a_id: 't', team_b_id: 'x', veto_run: null },
      ],
      []
    )
    expect(stats.vetoes).toBe(0)
    expect(stats.maps).toEqual([])
  })

  it('records map results from either side, merging names case-insensitively', () => {
    const stats = teamVetoStats(
      't',
      [],
      [
        { map_name: 'Lotus', team_a_rounds: 13, team_b_rounds: 7, team_a_id: 't' },
        { map_name: 'lotus', team_a_rounds: 13, team_b_rounds: 7, team_a_id: 'x' },
        { map_name: 'Bind', team_a_rounds: 9, team_b_rounds: 13, team_a_id: 'x' },
        { map_name: 'Bind', team_a_rounds: null, team_b_rounds: 13, team_a_id: 'x' },
      ]
    )
    expect(stats.maps).toEqual([
      expect.objectContaining({ map: 'Lotus', wins: 1, losses: 1 }),
      expect.objectContaining({ map: 'Bind', wins: 1, losses: 0 }),
    ])
  })
})
