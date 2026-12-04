/**
 * Regular-season groups: a season can split its teams into groups (Group A,
 * Group B, …) that each keep their own standings table.
 *
 * The season's group names, in display order, live in `seasons.metadata.groups`;
 * a team's group is `teams.metadata.group`. A team with no group (or one whose
 * group the season no longer lists) is ranked with the other ungrouped teams,
 * so a season that never sets groups keeps its single table.
 *
 * Client-safe so the admin page, the leaderboard and the server share it.
 */

export const DEFAULT_GROUP_NAMES = ['Group A', 'Group B']

const MAX_GROUPS = 8
const MAX_NAME = 30

function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const name = value.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME)
  return name || null
}

/** The season's group names, de-duplicated and in order. */
export function sanitizeGroupNames(value: unknown): string[] {
  const names: string[] = []
  for (const entry of Array.isArray(value) ? value : []) {
    const name = cleanName(entry)
    if (name && !names.some((n) => n.toLowerCase() === name.toLowerCase())) names.push(name)
    if (names.length >= MAX_GROUPS) break
  }
  return names
}

export function seasonGroupNames(metadata: unknown): string[] {
  const raw = metadata && typeof metadata === 'object' ? (metadata as Record<string, unknown>) : {}
  return sanitizeGroupNames(raw.groups)
}

/** A team's group, if the season lists it. */
export function teamGroup(teamMetadata: unknown, groups: string[]): string | null {
  const raw =
    teamMetadata && typeof teamMetadata === 'object'
      ? (teamMetadata as Record<string, unknown>)
      : {}
  const name = cleanName(raw.group)
  if (!name) return null
  return groups.find((g) => g.toLowerCase() === name.toLowerCase()) ?? null
}

/** Sort key: the season's group order, ungrouped teams last. */
export function groupOrder(group: string | null, groups: string[]): number {
  const index = group == null ? -1 : groups.indexOf(group)
  return index === -1 ? groups.length : index
}
