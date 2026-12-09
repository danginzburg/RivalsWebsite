import { redirect } from '@sveltejs/kit'
import { requireWriter } from '$lib/server/auth/profile'
import { loadEditableArticles } from '$lib/server/articles'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) throw redirect(303, '/auth/login?returnTo=/write')
  const writer = await requireWriter(locals.user)
  return {
    articles: await loadEditableArticles(writer),
    isAdmin: writer.role === 'admin',
  }
}
