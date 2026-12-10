import { TEAM_BALANCE_RANKS } from '$lib/team-balance'

/**
 * Player score formula.
 *
 *   score = 0.75·R + 0.25·S
 *
 * Where:
 *   R = rank score, 0.35·current + 0.65·peak rank points since V26 Act 1
 *   S = performance score, in the same rank points as R
 *
 * S comes from the player's league performance against the whole league (see
 * `$lib/server/signups/performance-model`), placed on the rank scale by how
 * far it sits from the season's average signup (`buildPerformanceScale`):
 *
 *   S = average rank score + (performance − average performance)
 *                            / spread of performance × spread of rank scores
 *
 * So an average performer gets the average signup's rank score, and each
 * standard deviation is worth one standard deviation of rank. There is no cap
 * in either direction, and no single player sets the scale.
 *
 * A player without league stats gets the average performance score of players
 * at their rank (a line fitted on everyone with stats). Where that is below
 * their rank score it applies in full; where it is above, they get half the
 * difference, so low ranks get some of the lift without becoming a bargain.
 *
 * Rank points are a straight linear scale — Iron 1 = 1 up to Radiant = 25 —
 * deliberately not the team calculator's scale, which spaces Immortal and
 * Radiant further apart.
 *
 * A player without both ranks is unverified and gets no score rather than a
 * partial one.
 */

export const SCORE_WEIGHTS = {
  current: 0.35,
  peak: 0.65,
  rank: 0.75,
  performance: 0.25,
} as const

/** Rank name → points, by position on the league scale (Iron 1 = 1 … Radiant = 25). */
const RANK_POINTS = new Map<string, number>(TEAM_BALANCE_RANKS.map((r, i) => [r.name, i + 1]))

export function rankPoints(rankName: string | null | undefined): number | null {
  if (!rankName) return null
  return RANK_POINTS.get(rankName) ?? null
}

/** 0.35·current + 0.65·peak, or null without both ranks. */
export function rankScore(
  currentRank: string | null | undefined,
  peakRank: string | null | undefined
): number | null {
  const c = rankPoints(currentRank)
  const p = rankPoints(peakRank)
  if (c == null || p == null) return null
  return SCORE_WEIGHTS.current * c + SCORE_WEIGHTS.peak * p
}

/** A player's league performance, the input to the performance score. */
export type Performance = {
  /** Standard deviations above (+) or below (−) the league average. */
  perf: number
  /** The rank the player held when the stats were played, for display. */
  rankThen: string | null
}

/**
 * How performance turns into a performance score for one season's signups.
 * Built from the signups themselves by `buildPerformanceScale`.
 */
export type PerformanceScale = {
  /** Average rank score of the season's signups. */
  rankMean: number
  /** Spread (standard deviation) of their rank scores. */
  rankSd: number
  /** Average performance of the signups with league stats. */
  perfMean: number
  /** Spread (standard deviation) of that performance. */
  perfSd: number
  /** Average performance score at a rank score r, for players without stats: a + b·r. */
  noStats: { a: number; b: number }
}

/** Share of the rank-average lift a player without stats gets when it is above their rank. */
const NO_STATS_LIFT_SHARE = 0.5

/** Performance score from stats: distance from the average, on the rank scale. */
function scaledPerformance(perf: number, scale: PerformanceScale): number {
  return scale.rankMean + ((perf - scale.perfMean) / scale.perfSd) * scale.rankSd
}

const mean = (xs: number[]) => xs.reduce((a, v) => a + v, 0) / xs.length
const sd = (xs: number[]) => {
  const m = mean(xs)
  return Math.sqrt(mean(xs.map((v) => (v - m) ** 2)))
}

/**
 * Build the scale from every scored signup in the season: the average and
 * spread of rank and of performance, and the fitted average for players
 * without stats. Returns null when fewer than two signups have stats or
 * their performance has no spread.
 */
export function buildPerformanceScale(
  players: Array<{ rankScore: number | null; perf: number | null }>
): PerformanceScale | null {
  const withStats = players.filter(
    (p): p is { rankScore: number; perf: number } =>
      p.rankScore != null && p.perf != null && Number.isFinite(p.perf)
  )
  if (withStats.length < 2) return null
  const ranks = players.map((p) => p.rankScore).filter((r): r is number => r != null)
  const perfs = withStats.map((p) => p.perf)
  const perfSd = sd(perfs)
  if (!(perfSd > 0)) return null
  const partial = {
    rankMean: mean(ranks),
    rankSd: sd(ranks),
    perfMean: mean(perfs),
    perfSd,
    noStats: { a: 0, b: 1 },
  }

  // Least squares of performance score on rank score.
  const xs = withStats.map((p) => p.rankScore)
  const ys = withStats.map((p) => scaledPerformance(p.perf, partial))
  const mx = mean(xs)
  const my = mean(ys)
  const sxx = xs.reduce((a, v) => a + (v - mx) ** 2, 0)
  const b = sxx > 0 ? xs.reduce((a, v, i) => a + (v - mx) * (ys[i] - my), 0) / sxx : 0
  return { ...partial, noStats: { a: my - b * mx, b } }
}

/**
 * Performance score, in rank points. Without a scale (no season pool yet) it
 * is the rank score itself, so the total is just the rank.
 */
export function performanceScore(
  performance: Performance | null | undefined,
  rank: number,
  scale: PerformanceScale | null | undefined
): number {
  if (!scale) return rank
  if (performance && Number.isFinite(performance.perf)) {
    return scaledPerformance(performance.perf, scale)
  }
  const average = scale.noStats.a + scale.noStats.b * rank
  return average <= rank ? average : rank + NO_STATS_LIFT_SHARE * (average - rank)
}

type ScoreBreakdown = {
  currentPoints: number | null
  peakPoints: number | null
  /** 0.35·C + 0.65·P, or null when either rank is missing. */
  weightedRankScore: number | null
  /** The performance score, or null when either rank is missing. */
  performanceScore: number | null
  /** 0.75·rank + 0.25·performance, or null when unverified. */
  total: number | null
}

export function computePlayerScore(input: {
  currentRank: string | null
  peakRank: string | null
  performance: Performance | null
  scale: PerformanceScale | null
}): ScoreBreakdown {
  const currentPoints = rankPoints(input.currentRank)
  const peakPoints = rankPoints(input.peakRank)
  const weightedRankScore = rankScore(input.currentRank, input.peakRank)
  if (weightedRankScore == null) {
    return {
      currentPoints,
      peakPoints,
      weightedRankScore: null,
      performanceScore: null,
      total: null,
    }
  }
  const perfScore = performanceScore(input.performance, weightedRankScore, input.scale)
  return {
    currentPoints,
    peakPoints,
    weightedRankScore,
    performanceScore: perfScore,
    total: SCORE_WEIGHTS.rank * weightedRankScore + SCORE_WEIGHTS.performance * perfScore,
  }
}

/** Round for storage and display — two decimals is plenty of precision here. */
export function roundRating(value: number): number {
  return Math.round(value * 100) / 100
}

/** Rank names offered in the signup form, excluding the Unranked sentinel. */
export const SIGNUP_RANK_OPTIONS = TEAM_BALANCE_RANKS.map((r) => ({
  value: r.name,
  label: r.name,
}))
