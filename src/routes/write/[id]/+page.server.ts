import { error, redirect } from '@sveltejs/kit'
import { requireWriter } from '$lib/server/auth/profile'
import { canEditArticle, loadArticleById } from '$lib/server/articles'
import type { PageServerLoad } from './$types'

/** `/write/new` opens an empty editor; the first save creates the article. */
export const load: PageServerLoad = async ({ locals, params }) => {
  if (!locals.user) throw redirect(303, `/auth/login?returnTo=/write/${params.id}`)
  const writer = await requireWriter(locals.user)

  if (params.id === 'new') return { article: null, isAdmin: writer.role === 'admin' }

  const article = await loadArticleById(params.id)
  if (!article) throw error(404, 'Article not found')
  if (!canEditArticle(writer, article)) throw error(403, 'You can only edit your own articles')
  return { article, isAdmin: writer.role === 'admin' }
}
