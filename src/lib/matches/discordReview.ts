/**
 * `matches.discord_review`: what a player set from the match's Discord
 * scheduling thread (the match itself, or its time) that staff haven't
 * reviewed yet. It is live either way; review only keeps or undoes it. Shared
 * by the bot (src/lib/server/discord-bot/review.ts) and the admin match list.
 */

export type ReviewEntry = { by: string | null; at: string }
/** `to` is null for a postponement: the time was taken off with no new one yet. */
export type TimeReview = ReviewEntry & { from: string | null; to: string | null }

/** `matches.discord_review`: what still waits on staff; null when nothing does. */
export type DiscordReview = { match?: ReviewEntry; time?: TimeReview }

export function readReview(value: unknown): DiscordReview {
  if (!value || typeof value !== 'object') return {}
  const raw = value as Record<string, unknown>
  const review: DiscordReview = {}
  if (raw.match && typeof raw.match === 'object') review.match = raw.match as ReviewEntry
  if (raw.time && typeof raw.time === 'object') review.time = raw.time as TimeReview
  return review
}

/** The review with one part cleared, as stored: null once nothing is left. */
export function clearReview(
  value: unknown,
  part: keyof DiscordReview | 'all'
): DiscordReview | null {
  if (part === 'all') return null
  const review = { ...readReview(value) }
  delete review[part]
  return review.match || review.time ? review : null
}

/** Anything waiting on staff, for the admin list. */
export function reviewLabel(value: unknown): string | null {
  const review = readReview(value)
  if (review.match && review.time) return 'New match and time need review'
  if (review.match) return 'New match needs review'
  if (review.time) return 'Time change needs review'
  return null
}
