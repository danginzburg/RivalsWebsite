/** Cookie holding the browser's IANA time zone, so the server can render dates in it. */
export const TIME_ZONE_COOKIE = 'tz'

/** Save the browser's time zone for the next server render. Browser only. */
export function rememberTimeZone() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (!zone) return
  const current = document.cookie
    .split('; ')
    .find((part) => part.startsWith(`${TIME_ZONE_COOKIE}=`))
    ?.slice(TIME_ZONE_COOKIE.length + 1)
  if (current && decodeURIComponent(current) === zone) return
  document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(zone)}; path=/; max-age=31536000; samesite=lax`
}
