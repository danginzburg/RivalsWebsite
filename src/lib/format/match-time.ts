/**
 * A match time in the viewer's zone, led by the weekday: "Sun, Aug 9, 8:00 PM CDT".
 * The year is added for dates outside the current year, so old results stay unambiguous.
 */
export function formatMatchTime(value: string | null | undefined, fallback = 'Date TBD'): string {
  if (!value) return fallback
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return fallback
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' as const } : {}),
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  })
}
