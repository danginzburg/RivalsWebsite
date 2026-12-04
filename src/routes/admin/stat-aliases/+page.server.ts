import { redirect } from '@sveltejs/kit'
import { requireAdmin } from '$lib/server/auth/profile'
import { loadAliasReview } from '$lib/server/players/stat-aliases'

export const load = async ({ locals }: { locals: App.Locals }) => {
  if (!locals.user) {
    throw redirect(303, '/auth/login?returnTo=/admin/stat-aliases')
  }
  await requireAdmin(locals.user)
  return { review: await loadAliasReview() }
}
