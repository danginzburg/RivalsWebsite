import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * A tiny stand-in for the articles table: enough of the query builder for
 * saveArticle and deleteArticle (eq filters, select, update, insert, delete).
 */
type Row = Record<string, unknown>
const db = vi.hoisted(() => ({ articles: [] as Row[], clock: 0 }))

vi.mock('$lib/supabase/admin', () => {
  function from(table: string) {
    const filters: [string, unknown][] = []
    let op: 'select' | 'update' | 'insert' | 'delete' = 'select'
    let payload: Row = {}

    const run = async (single: boolean) => {
      if (table !== 'articles') return { data: single ? null : [], error: null }
      const matches = db.articles.filter((row) => filters.every(([c, v]) => row[c] === v))
      if (op === 'insert') {
        const row: Row = {
          id: `00000000-0000-0000-0000-00000000000${db.articles.length + 1}`,
          pinned: false,
          published_at: null,
          created_at: 't0',
          ...payload,
          updated_at: `t${++db.clock}`,
        }
        row.author = { id: row.author_profile_id, display_name: 'Author' }
        db.articles.push(row)
        return { data: row, error: null }
      }
      if (op === 'update') {
        for (const row of matches) Object.assign(row, payload, { updated_at: `t${++db.clock}` })
        return { data: single ? (matches[0] ?? null) : matches, error: null }
      }
      if (op === 'delete') {
        db.articles = db.articles.filter((row) => !matches.includes(row))
        return { data: null, error: null }
      }
      return { data: single ? (matches[0] ?? null) : matches, error: null }
    }

    const query = {
      select: () => query,
      order: () => query,
      limit: () => query,
      in: () => query,
      like: () => query,
      eq: (column: string, value: unknown) => (filters.push([column, value]), query),
      update: (p: Row) => ((op = 'update'), (payload = p), query),
      insert: (p: Row) => ((op = 'insert'), (payload = p), query),
      delete: () => ((op = 'delete'), query),
      maybeSingle: () => run(true),
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
        run(false).then(resolve, reject),
    }
    return query
  }

  return {
    supabaseAdmin: {
      from,
      storage: {
        from: () => ({
          getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/${path}` } }),
          remove: async () => ({ error: null }),
        }),
      },
    },
  }
})

import { ArticleConflictError, canEditArticle, deleteArticle, saveArticle } from './index'

const WRITER = { id: 'writer-1', role: 'writer' }
const OTHER_WRITER = { id: 'writer-2', role: 'writer' }
const ADMIN = { id: 'admin-1', role: 'admin' }

async function status(promise: Promise<unknown>): Promise<number | string> {
  try {
    await promise
    return 'ok'
  } catch (err) {
    if (err instanceof ArticleConflictError) return 'conflict'
    return (err as { status?: number }).status ?? 'error'
  }
}

beforeEach(() => {
  db.articles = []
  db.clock = 0
})

describe('canEditArticle', () => {
  it('lets authors and admins edit, nobody else', () => {
    const article = { author: { id: 'writer-1', name: 'A' } }
    expect(canEditArticle(WRITER, article)).toBe(true)
    expect(canEditArticle(ADMIN, article)).toBe(true)
    expect(canEditArticle(OTHER_WRITER, article)).toBe(false)
    expect(canEditArticle(OTHER_WRITER, { author: null })).toBe(false)
  })
})

describe('saveArticle', () => {
  it('creates a draft owned by the writer, with a slug from the title', async () => {
    const article = await saveArticle(
      WRITER,
      null,
      { title: 'Week 3 Recap!' },
      {
        expectedUpdatedAt: null,
      }
    )
    expect(article).toMatchObject({
      slug: 'week-3-recap',
      status: 'draft',
      publishedAt: null,
      author: { id: 'writer-1' },
    })
  })

  it('stamps the publish date once and keeps it through unpublish and republish', async () => {
    const draft = await saveArticle(WRITER, null, { title: 'A' }, { expectedUpdatedAt: null })
    const live = await saveArticle(
      WRITER,
      draft.id,
      { title: 'A' },
      {
        status: 'published',
        expectedUpdatedAt: draft.updatedAt,
      }
    )
    expect(live.publishedAt).toBeTruthy()
    const hidden = await saveArticle(
      WRITER,
      live.id,
      { title: 'A' },
      {
        status: 'draft',
        expectedUpdatedAt: live.updatedAt,
      }
    )
    const again = await saveArticle(
      WRITER,
      live.id,
      { title: 'A' },
      {
        status: 'published',
        expectedUpdatedAt: hidden.updatedAt,
      }
    )
    expect(again.publishedAt).toBe(live.publishedAt)
  })

  it("refuses a writer editing someone else's article but lets an admin", async () => {
    const draft = await saveArticle(WRITER, null, { title: 'Mine' }, { expectedUpdatedAt: null })
    const edit = { title: 'Changed' }
    expect(
      await status(
        saveArticle(OTHER_WRITER, draft.id, edit, { expectedUpdatedAt: draft.updatedAt })
      )
    ).toBe(403)
    expect(
      await status(saveArticle(ADMIN, draft.id, edit, { expectedUpdatedAt: draft.updatedAt }))
    ).toBe('ok')
  })

  it('refuses to overwrite a save made since the editor opened', async () => {
    const draft = await saveArticle(WRITER, null, { title: 'A' }, { expectedUpdatedAt: null })
    await saveArticle(WRITER, draft.id, { title: 'B' }, { expectedUpdatedAt: draft.updatedAt })
    expect(
      await status(
        saveArticle(WRITER, draft.id, { title: 'C' }, { expectedUpdatedAt: draft.updatedAt })
      )
    ).toBe('conflict')
  })

  it('only lets admins pin', async () => {
    const draft = await saveArticle(
      WRITER,
      null,
      { title: 'A' },
      {
        pinned: true,
        expectedUpdatedAt: null,
      }
    )
    expect(draft.pinned).toBe(false)
    const pinned = await saveArticle(
      ADMIN,
      draft.id,
      { title: 'A' },
      {
        pinned: true,
        expectedUpdatedAt: draft.updatedAt,
      }
    )
    expect(pinned.pinned).toBe(true)
  })

  it('needs a title', async () => {
    expect(
      await status(saveArticle(WRITER, null, { title: '  ' }, { expectedUpdatedAt: null }))
    ).toBe(400)
  })

  it('ignores a cover path that is not an uploaded object', async () => {
    const article = await saveArticle(
      WRITER,
      null,
      { title: 'A', coverImagePath: '../../etc/passwd' },
      { expectedUpdatedAt: null }
    )
    expect(article.coverUrl).toBeNull()
  })
})

describe('deleteArticle', () => {
  it("refuses a writer deleting someone else's article", async () => {
    const draft = await saveArticle(WRITER, null, { title: 'A' }, { expectedUpdatedAt: null })
    expect(await status(deleteArticle(OTHER_WRITER, draft.id))).toBe(403)
    expect(await status(deleteArticle(WRITER, draft.id))).toBe('ok')
    expect(db.articles).toHaveLength(0)
  })
})
