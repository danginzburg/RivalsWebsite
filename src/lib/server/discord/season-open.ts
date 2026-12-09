/*
 * Whether a team's season still takes team posts (rosters, logos).
 *
 * Teams are approved and rosters announced before the season starts, while the
 * season is still the signup season and not yet marked active. So the active
 * season counts, and so does the upcoming one: the signups-open season, or one
 * whose start date is still ahead.
 */

export const SEASON_OPEN_COLUMNS = 'is_active, signups_open, starts_on'

export type SeasonOpenFields = {
  is_active?: boolean | null
  signups_open?: boolean | null
  starts_on?: string | null
}

export function seasonTakesTeamPosts(
  season: SeasonOpenFields | null | undefined,
  now: Date = new Date()
): boolean {
  if (!season) return false
  if (season.is_active || season.signups_open) return true
  // starts_on is a date; compare as YYYY-MM-DD.
  const today = now.toISOString().slice(0, 10)
  return Boolean(season.starts_on && season.starts_on > today)
}
