/**
 * Name rules for matching unlinked past stat lines to players. Kept free of
 * database access so they can be tested on their own; `stat-aliases.ts` does
 * the loading.
 */

/**
 * The name a stat line is linked by: the part before any `#tag`, trimmed and
 * lower-cased. The performance model and `rematch_rivals_group_stats` use the
 * same rule, so every row sharing this base belongs to one player.
 */
export function statNameBase(name: string | null | undefined): string {
  return String(name ?? '')
    .split('#')[0]
    .trim()
    .toLowerCase()
}

/** The base with punctuation and spaces dropped, so `mr.basil` and `MrBasil` compare equal. */
export function compactName(name: string | null | undefined): string {
  return statNameBase(name).replace(/[^a-z0-9]/g, '')
}

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        prev[j] + 1,
        next[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      )
    }
    prev = next
  }
  return prev[b.length]
}

export type NameMatch = 'exact' | 'similar'

/**
 * How a player's known name relates to a stat name, if at all. Both sides are
 * compacted first. `similar` is one containing the other (both at least 4
 * characters) or a typo apart: one edit for names of 5-7 characters, two for
 * longer. Short names are left out because they collide by chance.
 */
export function compareNames(known: string, stat: string): NameMatch | null {
  const a = compactName(known)
  const b = compactName(stat)
  if (a.length < 3 || b.length < 3) return null
  if (a === b) return 'exact'
  if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) return 'similar'
  const shorter = Math.min(a.length, b.length)
  if (shorter >= 5 && editDistance(a, b) <= (shorter >= 8 ? 2 : 1)) return 'similar'
  return null
}

/** Escape `%`, `_` and `\` so a name can be used literally in an ILIKE pattern. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`)
}
