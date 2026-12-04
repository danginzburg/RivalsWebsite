import { supabaseAdmin } from '$lib/supabase/admin'
import { computeSignupValue } from './index'
import { loadPerformanceForPlayers } from './performance'

export type RescoreChange = { profileId: string; before: number | null; after: number | null }

/**
 * Recompute every signup score in a season with the current formula and save
 * the ones that changed. Linking past stats to one player moves the others a
 * little too, since each stat is compared with everyone of the same rank, so
 * the whole season is redone rather than just that player.
 */
export async function rescoreSeasonSignups(
  seasonId: string
): Promise<{ changes: RescoreChange[]; approvedChanged: boolean }> {
  const { data: signups, error } = await supabaseAdmin
    .from('player_signups')
    .select('id, profile_id, current_rank, peak_rank, computed_value, status')
    .eq('season_id', seasonId)
  if (error) throw new Error(`Failed to load signups: ${error.message}`)

  const rows = signups ?? []
  const performance = await loadPerformanceForPlayers(rows.map((s) => s.profile_id))
  const changes: RescoreChange[] = []
  let approvedChanged = false

  for (const s of rows) {
    const after = computeSignupValue({
      current_rank: s.current_rank,
      peak_rank: s.peak_rank,
      performance: performance.get(s.profile_id) ?? null,
    })
    const before = s.computed_value == null ? null : Number(s.computed_value)
    if (after === before) continue
    const { error: saveError } = await supabaseAdmin
      .from('player_signups')
      .update({ computed_value: after })
      .eq('id', s.id)
    if (saveError) throw new Error(`Failed to save a signup score: ${saveError.message}`)
    changes.push({ profileId: s.profile_id, before, after })
    if (s.status === 'approved') approvedChanged = true
  }

  return { changes, approvedChanged }
}
