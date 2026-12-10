import { describe, expect, it } from 'vitest'

import {
  buildPerformanceScale,
  computePlayerScore,
  performanceScore,
  rankPoints,
  rankScore,
  roundRating,
  type PerformanceScale,
} from './formula'

describe('rankPoints', () => {
  it('uses a linear scale from Iron 1 to Radiant', () => {
    expect(rankPoints('Iron 1')).toBe(1)
    expect(rankPoints('Silver 1')).toBe(7)
    expect(rankPoints('Ascendant 3')).toBe(21)
    expect(rankPoints('Immortal 1')).toBe(22)
    expect(rankPoints('Immortal 2')).toBe(23)
    expect(rankPoints('Radiant')).toBe(25)
  })

  it('returns null for missing or unknown ranks', () => {
    expect(rankPoints(null)).toBeNull()
    expect(rankPoints('Unrated')).toBeNull()
  })
})

describe('rankScore', () => {
  it('weights peak 0.65 and current 0.35', () => {
    expect(rankScore('Immortal 1', 'Immortal 2')).toBeCloseTo(22.65, 10)
    expect(rankScore('Ascendant 2', null)).toBeNull()
  })
})

/** Average signup 19, 4 rank points per SD; no-stats line 7 + 0.6·r. */
const SCALE: PerformanceScale = {
  rankMean: 19,
  rankSd: 4,
  perfMean: 0,
  perfSd: 1,
  noStats: { a: 7, b: 0.6 },
}

describe('performanceScore', () => {
  it('places performance by its distance from the average, with no cap', () => {
    expect(performanceScore({ perf: 0, rankThen: null }, 10, SCALE)).toBe(19)
    expect(performanceScore({ perf: 1, rankThen: null }, 10, SCALE)).toBe(23)
    expect(performanceScore({ perf: -1, rankThen: null }, 22, SCALE)).toBe(15)
    expect(performanceScore({ perf: 3, rankThen: null }, 25, SCALE)).toBe(31)
  })

  it('gives a player without stats the rank average, with half of any lift above their rank', () => {
    // 7 + 0.6 × 25 = 22 is below Radiant: held to average.
    expect(performanceScore(null, 25, SCALE)).toBeCloseTo(22, 10)
    // 7 + 0.6 × 11 = 13.6 is above Gold 2: half the 2.6 lift.
    expect(performanceScore(null, 11, SCALE)).toBeCloseTo(12.3, 10)
  })

  it('is the rank score itself without a scale', () => {
    expect(performanceScore({ perf: 1, rankThen: null }, 18, null)).toBe(18)
  })
})

describe('buildPerformanceScale', () => {
  it('takes the average and spread of rank and performance, and fits the no-stats line', () => {
    const scale = buildPerformanceScale([
      { rankScore: 13, perf: -1 },
      { rankScore: 19, perf: 0 },
      { rankScore: 25, perf: 1 },
      { rankScore: 20, perf: null },
      { rankScore: null, perf: 3 },
    ])!
    expect(scale.rankMean).toBeCloseTo(19.25, 10)
    expect(scale.perfMean).toBeCloseTo(0, 10)
    expect(scale.perfSd).toBeCloseTo(Math.sqrt(2 / 3), 10)
    // An average performer sits at the average rank score, so the line passes
    // through (19, 19.25): the mean rank of players with stats and the mean score.
    expect(scale.noStats.a + 19 * scale.noStats.b).toBeCloseTo(19.25, 10)
  })

  it('needs at least two players with stats and some spread', () => {
    expect(buildPerformanceScale([{ rankScore: 20, perf: 1 }])).toBeNull()
    expect(
      buildPerformanceScale([
        { rankScore: 20, perf: 1 },
        { rankScore: 15, perf: 1 },
      ])
    ).toBeNull()
  })
})

describe('computePlayerScore', () => {
  it('is 0.75 × rank + 0.25 × performance', () => {
    const result = computePlayerScore({
      currentRank: 'Immortal 1',
      peakRank: 'Immortal 2',
      performance: { perf: 1, rankThen: 'Immortal 1' },
      scale: SCALE,
    })
    expect(result.weightedRankScore).toBeCloseTo(22.65, 10)
    expect(result.performanceScore).toBe(23)
    expect(roundRating(result.total!)).toBe(22.74)
  })

  it('leaves the total blank when either rank is missing', () => {
    const noPeak = computePlayerScore({
      currentRank: 'Ascendant 2',
      peakRank: null,
      performance: { perf: 1, rankThen: 'Ascendant 2' },
      scale: SCALE,
    })
    expect(noPeak.currentPoints).toBe(20)
    expect(noPeak.total).toBeNull()
    expect(noPeak.performanceScore).toBeNull()
  })

  it('scores a player without stats at the rank average when that is lower', () => {
    const result = computePlayerScore({
      currentRank: 'Diamond 3',
      peakRank: 'Diamond 3',
      performance: null,
      scale: SCALE,
    })
    // 7 + 0.6 × 18 = 17.8 is under Diamond 3's 18, so it applies.
    expect(roundRating(result.total!)).toBe(roundRating(0.75 * 18 + 0.25 * 17.8))
  })
})
