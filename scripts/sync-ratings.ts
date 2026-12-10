/**
 * Bring #ratings in line with the signup season's approved players.
 *
 *   npm run discord:sync-ratings
 *
 * The site resyncs #ratings itself when a signup changes through the admin
 * API. Run this after changing signups any other way, such as SQL in the
 * Supabase dashboard, which the site never hears about.
 */
import { loadSignupSeason } from '$lib/server/signups/season'
import { loadApprovedSignupRatings } from '$lib/server/signups/ratings-list'
import { webhookUrlFor } from '$lib/server/discord/config'
import { syncRatingsList } from '$lib/server/discord/ratings'

if (!webhookUrlFor('ratings')) throw new Error('No #ratings webhook configured; nothing to sync')
const season = await loadSignupSeason()
if (!season) throw new Error('No signup season; nothing to sync')

const approved = await loadApprovedSignupRatings(season.id)
await syncRatingsList()
console.log(`Synced #ratings for ${season.name}: ${approved.length} approved players`)
