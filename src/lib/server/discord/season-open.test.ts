import { describe, expect, it } from 'vitest'
import { seasonTakesTeamPosts } from './season-open'

const now = new Date('2026-12-08T12:00:00Z')

describe('seasonTakesTeamPosts', () => {
  it('accepts the active season', () => {
    expect(seasonTakesTeamPosts({ is_active: true }, now)).toBe(true)
  })
  it('accepts the signup season before it is marked active', () => {
    expect(seasonTakesTeamPosts({ is_active: false, signups_open: true }, now)).toBe(true)
  })
  it('accepts a season that has not started yet', () => {
    expect(seasonTakesTeamPosts({ is_active: false, starts_on: '2027-01-10' }, now)).toBe(true)
  })
  it('refuses a past, inactive season', () => {
    expect(
      seasonTakesTeamPosts({ is_active: false, signups_open: false, starts_on: '2026-03-01' }, now)
    ).toBe(false)
    expect(seasonTakesTeamPosts({ is_active: false }, now)).toBe(false)
    expect(seasonTakesTeamPosts(null, now)).toBe(false)
  })
})
