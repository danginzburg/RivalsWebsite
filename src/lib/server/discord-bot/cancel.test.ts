import { describe, expect, it } from 'vitest'
import { cancelMatchProblem, matchCancelledMessage, type CancellableMatch } from './cancel'

const match: CancellableMatch = {
  pairing: 'Alpha vs Beta',
  status: 'scheduled',
  approval_status: 'approved',
  outOfGroup: true,
  teamIds: ['a', 'b'],
  mapCount: 0,
}

describe('cancelMatchProblem', () => {
  it('lets a player on either team cancel an out-of-group match', () => {
    expect(cancelMatchProblem({ match, isStaff: false, ownTeamIds: ['b'] })).toBeNull()
  })

  it('refuses players on other teams', () => {
    expect(cancelMatchProblem({ match, isStaff: false, ownTeamIds: ['c'] })).toContain(
      'Only players'
    )
    expect(cancelMatchProblem({ match, isStaff: false, ownTeamIds: [] })).toContain('Only players')
  })

  it('leaves group matches to staff', () => {
    const group = { ...match, outOfGroup: false }
    expect(cancelMatchProblem({ match: group, isStaff: false, ownTeamIds: ['a'] })).toContain(
      'Only staff'
    )
    expect(cancelMatchProblem({ match: group, isStaff: true, ownTeamIds: [] })).toBeNull()
  })

  it('refuses matches that are over, started, played or missing, even for staff', () => {
    const staff = (m: CancellableMatch | null) =>
      cancelMatchProblem({ match: m, isStaff: true, ownTeamIds: [] })
    expect(staff({ ...match, status: 'cancelled' })).toContain('already cancelled')
    expect(staff({ ...match, status: 'completed' })).toContain('completed')
    expect(staff({ ...match, status: 'live' })).toContain('started')
    expect(staff({ ...match, mapCount: 1 })).toContain('started')
    expect(staff({ ...match, approval_status: 'pending' })).toContain('isn’t on the site')
    expect(staff(null)).toContain('isn’t on the site')
  })
})

describe('matchCancelledMessage', () => {
  it('names who cancelled it and why, without pinging', () => {
    const msg = matchCancelledMessage({
      pairing: 'Alpha vs Beta',
      cancellerId: '123',
      reason: 'Beta can’t field five',
      matchUrl: 'https://example.com/matches/1',
    })
    expect(msg.content).toContain('**Alpha vs Beta** was cancelled by <@123>')
    expect(msg.content).toContain('Reason: Beta can’t field five')
    expect(msg.allowed_mentions.parse).toEqual([])
  })

  it('leaves out the reason line when none is given', () => {
    const msg = matchCancelledMessage({
      pairing: 'Alpha vs Beta',
      cancellerId: null,
      reason: '',
      matchUrl: 'https://example.com/matches/1',
    })
    expect(msg.content).not.toContain('Reason')
  })
})
