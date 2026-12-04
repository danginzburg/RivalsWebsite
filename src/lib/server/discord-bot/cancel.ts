import type { BotMessage } from './threads'

/**
 * `/cancel-match`, the parts with no database: who may cancel, and what the
 * bot says. Staff cancel any match from its thread. Players cancel only an
 * out-of-group match one of their teams plays in: those count for nothing in
 * the standings, so calling one off needs no staff decision — but only at
 * least 24 hours before the scheduled start. Later than that is staff's call.
 */

export type CancellableMatch = {
  pairing: string
  status: string | null
  approval_status: string | null
  outOfGroup: boolean
  teamIds: string[]
  /** Maps already on the match. */
  mapCount: number
  /** ISO start time, or null while the match has no time yet. */
  scheduledAt: string | null
}

const NO_PINGS = { parse: [] as string[] }

/** Players must cancel at least this long before the scheduled start. */
export const CANCEL_NOTICE_MS = 24 * 60 * 60 * 1000

/** Why this person can't cancel this match, or null if they can. */
export function cancelMatchProblem(input: {
  match: CancellableMatch | null
  isStaff: boolean
  ownTeamIds: string[]
  now?: number
}): string | null {
  const { match } = input
  if (!match || match.approval_status !== 'approved') return 'That match isn’t on the site.'
  if (match.status === 'cancelled') return `**${match.pairing}** is already cancelled.`
  if (match.status === 'completed') return 'That match is already completed.'
  if (match.status === 'live' || match.mapCount > 0) {
    return 'That match has started, so it can’t be cancelled from Discord. Ask staff to edit it on the site.'
  }
  if (input.isStaff) return null
  if (!match.outOfGroup) {
    return 'Only staff can cancel a group match. Ask staff in this thread if it needs calling off.'
  }
  if (!input.ownTeamIds.some((id) => match.teamIds.includes(id))) {
    return 'Only players on these two teams (or staff) can cancel this match.'
  }
  const start = match.scheduledAt ? Date.parse(match.scheduledAt) : NaN
  if (Number.isFinite(start) && start - (input.now ?? Date.now()) < CANCEL_NOTICE_MS) {
    return 'Matches can only be cancelled at least 24 hours before they start. Ask staff in this thread if it needs calling off.'
  }
  return null
}

/** The public reply once the match is cancelled. */
export function matchCancelledMessage(input: {
  pairing: string
  cancellerId: string | null
  reason: string
  matchUrl: string
}): BotMessage {
  const who = input.cancellerId ? ` by <@${input.cancellerId}>` : ''
  const reason = input.reason ? `\nReason: ${input.reason}` : ''
  return {
    content:
      `❌ **${input.pairing}** was cancelled${who}.${reason}\n` +
      `${input.matchUrl}\nThe Discord event is removed and this thread will close shortly.`,
    allowed_mentions: NO_PINGS,
  }
}
