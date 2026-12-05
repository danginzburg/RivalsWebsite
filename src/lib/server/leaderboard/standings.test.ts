import { describe, expect, it } from 'vitest'
import { applyAnnouncedOrder, type StandingsRow } from './standings'

function row(id: string, rank: number | null, group: string | null = null, wins = 0): StandingsRow {
  return {
    id,
    name: id.toUpperCase(),
    tag: null,
    logo_url: null,
    org: null,
    disbanded: false,
    group,
    stats: {
      rank,
      points: 0,
      series_played: wins,
      series_wins: wins,
      series_losses: 0,
      maps_played: 0,
      map_wins: 0,
      map_losses: 0,
      round_wins: 0,
      round_losses: 0,
      round_diff: 0,
      oog_wins: 0,
      oog_losses: 0,
      oog_points: 0,
    },
  }
}

const order = (rows: StandingsRow[]) => rows.map((r) => `${r.id}${r.stats?.rank ?? '-'}`)

describe('applyAnnouncedOrder', () => {
  it('keeps the live order when nothing has been announced', () => {
    const rows = [row('b', 1), row('a', 2)]
    expect(applyAnnouncedOrder(rows, [], null)).toBe(rows)
  })

  it('holds the announced order but shows live stats', () => {
    // Live: c jumped to first after a win; the announcement had a, b, c.
    const rows = [row('c', 1, null, 3), row('a', 2, null, 2), row('b', 3, null, 1)]
    const out = applyAnnouncedOrder(rows, [], { a: 1, b: 2, c: 3 })
    expect(order(out)).toEqual(['a1', 'b2', 'c3'])
    expect(out[2].stats?.series_wins).toBe(3)
    // The input is left alone.
    expect(rows[0].stats?.rank).toBe(1)
  })

  it('puts newly ranked teams after the announced ones, unranked last', () => {
    const rows = [row('n', 1), row('a', 2), row('b', 3), row('z', null)]
    const out = applyAnnouncedOrder(rows, [], { b: 1, a: 2 })
    expect(order(out)).toEqual(['b1', 'a2', 'n3', 'z-'])
  })

  it('orders and numbers each group on its own', () => {
    const rows = [
      row('a', 1, 'East'),
      row('b', 2, 'East'),
      row('c', 1, 'West'),
      row('d', 2, 'West'),
    ]
    const out = applyAnnouncedOrder(rows, ['East', 'West'], { b: 1, a: 2, c: 1, d: 2 })
    expect(order(out)).toEqual(['b1', 'a2', 'c1', 'd2'])
  })

  it('closes the gap a team dropping out of the standings leaves', () => {
    const rows = [row('a', 1), row('c', 2)]
    const out = applyAnnouncedOrder(rows, [], { a: 1, b: 2, c: 3 })
    expect(order(out)).toEqual(['a1', 'c2'])
  })
})
