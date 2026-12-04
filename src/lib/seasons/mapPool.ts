/**
 * A season's map pool lives on `seasons.metadata.map_pool` (map display names),
 * with `metadata.map_pool_mode` saying where it comes from:
 *   - 'custom': the admin picks the maps by hand.
 *   - 'competitive': the pool follows Valorant's ranked rotation. Maps are added
 *     as they enter the rotation and never removed, so a map that rotates out
 *     mid-season stays in that season's pool.
 * Seasons saved before the mode existed are 'custom'.
 *
 * `metadata.map_pool_retired` lists pool maps that are out of rotation: they stay
 * in the season's pool (they were played this season) but the veto skips them.
 *   - competitive: kept in step with the ranked rotation by the sync. A map
 *     leaving the rotation is retired; one coming back is restored.
 *   - custom: the admin retires maps by hand. The editor also flags any map that
 *     isn't in the current ranked rotation, since a custom pool can hold those on purpose.
 * The veto pool is the season pool minus the retired maps.
 */

export type MapPoolMode = 'competitive' | 'custom'

export function normalizeMapPoolMode(value: unknown): MapPoolMode {
  return value === 'competitive' ? 'competitive' : 'custom'
}

export function resolveMapPoolMode(
  metadata: Record<string, unknown> | null | undefined
): MapPoolMode {
  return normalizeMapPoolMode(metadata?.map_pool_mode)
}

/** Trimmed, de-duplicated map names, in order. */
export function sanitizeMapPool(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of value) {
    const name = typeof raw === 'string' ? raw.trim() : ''
    const key = name.toLowerCase()
    if (!name || seen.has(key)) continue
    seen.add(key)
    out.push(name)
  }
  return out
}

export function resolveMapPool(metadata: Record<string, unknown> | null | undefined): string[] {
  return sanitizeMapPool(metadata?.map_pool)
}

/**
 * The existing pool plus any rotation map it lacks. Nothing is ever dropped:
 * a map that left the rotation stays, because it was played this season.
 */
export function mergeRotationIntoPool(pool: string[], rotation: string[]): string[] {
  return sanitizeMapPool([...pool, ...rotation])
}

/** Comparison key for map names from different sources (Henrik, valorant-api, admins). */
export function mapKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** Retired maps, limited to ones still in the season's pool, in pool order. */
export function resolveRetiredMaps(metadata: Record<string, unknown> | null | undefined): string[] {
  const retired = new Set(sanitizeMapPool(metadata?.map_pool_retired).map(mapKey))
  return resolveMapPool(metadata).filter((name) => retired.has(mapKey(name)))
}

/** The maps a veto runs on: the season pool minus its retired maps. */
export function resolveVetoPool(metadata: Record<string, unknown> | null | undefined): string[] {
  const retired = new Set(resolveRetiredMaps(metadata).map(mapKey))
  return resolveMapPool(metadata).filter((name) => !retired.has(mapKey(name)))
}

/** The names that aren't in the ranked rotation, in order. */
export function outOfRotation(names: string[], rotation: string[]): string[] {
  const live = new Set(rotation.map(mapKey))
  return names.filter((name) => !live.has(mapKey(name)))
}

/**
 * A competitive pool after a rotation check: new rotation maps are added and
 * every pool map missing from the rotation is retired (and restored if it returns).
 */
export function applyRotation(
  pool: string[],
  rotation: string[]
): { pool: string[]; retired: string[] } {
  const next = mergeRotationIntoPool(pool, rotation)
  return { pool: next, retired: outOfRotation(next, rotation) }
}
