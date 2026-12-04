import { error, json, type RequestHandler } from '@sveltejs/kit'
import { syncMatchToDiscord } from '$lib/server/discord-events/sync'
import { requireAdmin } from '$lib/server/auth/profile'
import { supabaseAdmin } from '$lib/supabase/admin'
import { fetchAllRowsResult } from '$lib/server/supabase/fetch-all'
import type { MatchStreamRow } from '$lib/server/db-rows'
import { resolveTargetSeasonId } from '$lib/server/seasons/resolve'
import { normalizeSectionKey } from '$lib/stats/sections'

function normalizeOptional(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function parseScheduledAt(value: unknown): string | null {
  const raw = normalizeOptional(value)
  if (!raw) return null

  // The client sends an absolute UTC ISO string (converted from the viewer's
  // local wall-clock time in the browser). Do NOT accept a bare datetime-local
  // string here — new Date() would reinterpret it in the server's zone (UTC).
  const d = new Date(raw)
  if (!Number.isFinite(d.getTime())) {
    throw error(400, 'Invalid scheduledAt')
  }
  return d.toISOString()
}

export const GET: RequestHandler = async ({ locals, url }) => {
  await requireAdmin(locals.user)

  const seasonId = url.searchParams.get('seasonId')

  const buildQuery = () => {
    let query = supabaseAdmin.from('matches').select(
      `
      id,
      season_id,
      stage,
      status,
      approval_status,
      best_of,
      scheduled_at,
      ended_at,
      metadata,
      discord_review,
      team_a_id,
      team_b_id,
      winner_team_id,
      team_a_score,
      team_b_score,
      team_a:teams!matches_team_a_id_fkey (id, name, tag),
      team_b:teams!matches_team_b_id_fkey (id, name, tag)
    `
    )

    if (seasonId === '__none__') {
      query = query.is('season_id', null)
    } else if (seasonId) {
      query = query.eq('season_id', seasonId)
    }

    // Match the initial page load's ordering so a post-save refetch doesn't reshuffle the list.
    return query
      .order('scheduled_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })
      .order('id')
  }
  const { data: matches, error: matchesError } = await fetchAllRowsResult(buildQuery)

  if (matchesError) throw error(500, 'Failed to load matches')

  const matchIds = (matches ?? []).map((match) => match.id)
  let streamsByMatch: Record<string, MatchStreamRow[]> = {}
  if (matchIds.length > 0) {
    const { data: streams, error: streamsError } = await supabaseAdmin
      .from('match_streams')
      .select('id, match_id, platform, stream_url, is_primary, status, metadata')
      .in('match_id', matchIds)
      .order('is_primary', { ascending: false })
      .order('created_at', { ascending: true })

    if (streamsError) throw error(500, 'Failed to load match streams')

    streamsByMatch = ((streams ?? []) as MatchStreamRow[]).reduce(
      (acc, stream) => {
        if (!acc[stream.match_id]) acc[stream.match_id] = []
        acc[stream.match_id].push(stream)
        return acc
      },
      {} as Record<string, MatchStreamRow[]>
    )
  }

  return json({
    matches: (matches ?? []).map((match) => ({
      ...match,
      streams: streamsByMatch[match.id] ?? [],
      vod_url: match.metadata?.youtube_vod_url ?? null,
      designation: match.metadata?.designation ?? null,
    })),
  })
}

export const POST: RequestHandler = async ({ locals, request, url }) => {
  const admin = await requireAdmin(locals.user)
  const body = await request.json().catch(() => ({}))

  const teamAId = normalizeOptional(body.teamAId)
  const teamBId = normalizeOptional(body.teamBId)
  const bestOf = Number(body.bestOf ?? 3)
  const scheduledAt = parseScheduledAt(body.scheduledAt)

  if (!teamAId || !teamBId) throw error(400, 'teamAId and teamBId are required')
  if (teamAId === teamBId) throw error(400, 'Teams must be different')
  if (![1, 3, 5].includes(bestOf)) throw error(400, 'bestOf must be one of 1, 3 or 5')

  const { data: teams, error: teamsError } = await supabaseAdmin
    .from('teams')
    .select('id, approval_status')
    .in('id', [teamAId, teamBId])

  if (teamsError) throw error(500, 'Failed to validate teams')
  if ((teams ?? []).length !== 2) throw error(400, 'One or more teams not found')
  if (
    ((teams ?? []) as Array<{ approval_status: string | null }>).some(
      (t) => t.approval_status !== 'approved'
    )
  ) {
    throw error(400, 'Both teams must be approved')
  }

  // Defaults to the active season, but an explicit id lets an admin backfill
  // results for a past season.
  const targetSeasonId = await resolveTargetSeasonId(body.seasonId)

  const now = new Date().toISOString()
  const { data: created, error: createError } = await supabaseAdmin
    .from('matches')
    .insert({
      status: 'scheduled',
      approval_status: 'approved',
      best_of: bestOf,
      scheduled_at: scheduledAt,
      // Optional at creation; the batch generator reads it, and an admin can
      // set it later from the match editor.
      stage: normalizeSectionKey(body.stage),
      team_a_id: teamAId,
      team_b_id: teamBId,
      submitted_by_profile_id: admin.id,
      approved_by_profile_id: admin.id,
      approved_at: now,
      season_id: targetSeasonId,
    })
    .select(
      `
      id,
      season_id,
      stage,
      status,
      approval_status,
      best_of,
      scheduled_at,
      ended_at,
      metadata,
      discord_review,
      team_a_id,
      team_b_id,
      winner_team_id,
      team_a_score,
      team_b_score,
      team_a:teams!matches_team_a_id_fkey (id, name, tag),
      team_b:teams!matches_team_b_id_fkey (id, name, tag)
    `
    )
    .single()

  if (createError || !created) throw error(500, 'Failed to create match')

  await syncMatchToDiscord(created.id, url.origin)

  return json({ success: true, match: created })
}
