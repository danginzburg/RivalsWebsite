import { describe, expect, it } from 'vitest'
import {
  readyStep,
  reduceVeto,
  openingRows,
  vetoStep,
  vetoTurns,
  vetoView,
  type VetoActionRow,
  type VetoRun,
  type VetoSnapshot,
} from './veto'

const POOL = ['Haven', 'Corrode', 'Breeze', 'Split', 'Abyss', 'Pearl', 'Bind']
/** A snapshot with an open run; `over` sets run fields, `top` the snapshot's own. */
const snap = (over: Partial<VetoRun> = {}, top: Partial<VetoSnapshot> = {}): VetoSnapshot => {
  const run: VetoRun = {
    runId: 'run',
    bestOf: 3,
    pool: POOL,
    teamAId: 'a',
    teamBId: 'b',
    flippedAt: '2026-11-29T00:00:00Z',
    actions: [],
    ...over,
  }
  const prep = { ready: [], standIns: {}, coinWinnerId: null }
  return { bestOf: run.bestOf, pool: run.pool, notice: null, prep, run, ...top }
}
const withActions = (s: VetoSnapshot, actions: VetoActionRow[]) => ({
  ...s,
  run: { ...s.run!, actions },
})
const shape = (r: ReturnType<typeof vetoTurns>) =>
  'turns' in r ? r.turns.map((t) => `${t.team ?? '-'}${t.kind}`).join(' ') : r.error

describe('vetoTurns', () => {
  it('follows the VCT BO3 order, side picks after each pick and the decider', () => {
    expect(shape(vetoTurns(3, 7))).toBe(
      'Aban Bban Apick Bside Bpick Aside Aban Bban -decider Aside'
    )
  })
  it('gives BO1 six bans and Team A the side', () => {
    expect(shape(vetoTurns(1, 7))).toBe('Aban Bban Aban Bban Aban Bban -decider Aside')
  })
  it('adds leading bans for a bigger pool, ending with Team B', () => {
    expect(shape(vetoTurns(3, 8)).startsWith('Bban Aban Bban')).toBe(true)
    expect(shape(vetoTurns(3, 10)).startsWith('Bban Aban Bban Aban Bban')).toBe(true)
  })
  it('drops early bans for a smaller pool and blocks one too small', () => {
    expect(shape(vetoTurns(3, 3))).toBe('Apick Bside Bpick Aside -decider Aside')
    expect(shape(vetoTurns(5, 4))).toBe('Map pool too small for BO5')
  })
})

describe('vetoStep', () => {
  // Plays a whole veto, taking the first map left at each turn and Attacker on every side.
  function play(s: VetoSnapshot) {
    let actions: VetoActionRow[] = [...openingRows(s)]
    for (let guard = 0; guard < 30; guard++) {
      const v = vetoView(withActions(s, actions))
      if (!v.current) break
      const r = vetoStep(
        withActions(s, actions),
        { order: v.current.order, map: v.remaining[0], side: 'Attacker' },
        { teamId: v.current.teamId, isAdmin: false }
      )
      if ('error' in r) throw new Error(r.error)
      actions = [...actions, ...r.rows]
    }
    return actions
  }

  it('enforces the turn and the step order', () => {
    expect(vetoStep(snap(), { order: 0, map: 'Haven' }, { teamId: 'b', isAdmin: false })).toEqual({
      error: "It's not your team's turn.",
    })
    expect(
      vetoStep(snap(), { order: 1, map: 'Haven' }, { teamId: 'a', isAdmin: false })
    ).toMatchObject({
      error: expect.stringContaining('already took this step'),
    })
  })
  it('lets an admin act for either team and marks it', () => {
    const r = vetoStep(snap(), { order: 0, map: 'Haven' }, { teamId: null, isAdmin: true })
    expect(r).toMatchObject({ rows: [{ teamId: 'a', byAdmin: true, kind: 'ban', map: 'Haven' }] })
  })
  it('rejects a used map', () => {
    const first = vetoStep(snap(), { order: 0, map: 'Haven' }, { teamId: 'a', isAdmin: false })
    if ('error' in first) throw new Error(first.error)
    expect(
      vetoStep(
        snap({ actions: first.rows }),
        { order: 1, map: 'Haven' },
        { teamId: 'b', isAdmin: false }
      )
    ).toEqual({ error: 'Haven is unavailable. Choose a remaining map.' })
  })
  it('fills in the decider and recognizes completion', () => {
    const actions = play(snap())
    expect(vetoView(snap({ actions })).done).toBe(true)
    expect(actions.filter((a) => a.auto).map((a) => a.kind)).toEqual(['decider'])
  })
  it('stores the decider at open when the pool leaves no choice', () => {
    const rows = openingRows(snap({ bestOf: 1, pool: ['Bind'] }))
    expect(rows).toMatchObject([{ kind: 'decider', map: 'Bind', auto: true }])
  })
  it('stays closed with a notice', () => {
    expect(vetoView(snap({}, { notice: 'Not scheduled' })).current).toBe(null)
  })
})

describe('readyStep', () => {
  const teams: [string, string] = ['a', 'b']
  it('starts only once both teams are ready', () => {
    const one = readyStep([], 'a', true, teams)
    expect(one).toEqual({ ready: ['a'], start: false })
    expect(readyStep(one.ready, 'b', true, teams).start).toBe(true)
  })
  it('lets a team un-ready before the other readies', () => {
    expect(readyStep(['a'], 'a', false, teams)).toEqual({ ready: [], start: false })
    expect(readyStep(['a'], 'a', true, teams).ready).toEqual(['a'])
  })
})

describe('reduceVeto ready check', () => {
  const TEAMS: [string, string] = ['a', 'b']
  const captain = (id: string) => ({ teamId: id, captainTeamId: id, isAdmin: false })
  const unopened = snap({}, { run: null })
  const ok = (r: ReturnType<typeof reduceVeto>) => {
    if ('error' in r) throw new Error(r.error)
    return r.veto
  }

  it('flips once both are ready and lets only the winner choose who bans first', () => {
    const one = ok(
      reduceVeto(
        unopened,
        { op: 'ready', revision: 0, teamId: 'a', ready: true },
        captain('a'),
        TEAMS
      )
    )
    expect(one.prep.coinWinnerId).toBeNull()
    const both = ok(
      reduceVeto(one, { op: 'ready', revision: 0, teamId: 'b', ready: true }, captain('b'), TEAMS)
    )
    expect(both.run).toBeNull()
    const winner = both.prep.coinWinnerId!
    const loser = winner === 'a' ? 'b' : 'a'
    expect(TEAMS).toContain(winner)

    const start = { op: 'first', revision: 0, firstTeamId: loser } as const
    expect(reduceVeto(both, start, captain(loser), TEAMS)).toMatchObject({ status: 403 })
    const run = ok(reduceVeto(both, start, captain(winner), TEAMS))
    expect(run).toMatchObject({ run: { teamAId: loser, teamBId: winner }, prep: { ready: [] } })
    expect(run.run?.runId).toBeTruthy()
  })

  it('lets only an admin force the flip, and only before the coin is flipped', () => {
    const flip = { op: 'flip', revision: 0 } as const
    expect(reduceVeto(unopened, flip, captain('a'), TEAMS)).toMatchObject({ status: 403 })
    const admin = { teamId: null, captainTeamId: null, isAdmin: true }
    const flipped = ok(reduceVeto(unopened, flip, admin, TEAMS))
    expect(TEAMS).toContain(flipped.prep.coinWinnerId)
    expect(reduceVeto(flipped, flip, admin, TEAMS)).toMatchObject({ status: 409 })
    const first = { op: 'first', revision: 0, firstTeamId: 'a' } as const
    expect(reduceVeto(unopened, first, admin, TEAMS)).toMatchObject({ status: 409 })
  })

  it('makes reset return to an unflipped ready check', () => {
    const open = snap({}, { prep: { coinWinnerId: 'a', ready: [], standIns: {} } })
    const reset = ok(
      reduceVeto(
        open,
        { op: 'reset', revision: 0, runId: 'run' },
        { teamId: null, captainTeamId: null, isAdmin: true },
        TEAMS
      )
    )
    expect(reset).toMatchObject({ run: null, prep: { coinWinnerId: null, ready: [] } })
  })
})

describe('reduceVeto run commands and stand-ins', () => {
  const teams: [string, string] = ['a', 'b']
  const admin = { teamId: null, captainTeamId: null, isAdmin: true }
  const captain = { teamId: 'a', captainTeamId: 'a', isAdmin: false }

  it('records an admin act and audits the recorded step', () => {
    const step: VetoActionRow = {
      order: 0,
      kind: 'ban',
      teamId: 'a',
      map: 'Haven',
      side: null,
      byAdmin: true,
      auto: false,
    }
    expect(
      reduceVeto(
        snap(),
        { op: 'act', revision: 0, runId: 'run', choice: { map: 'Haven' } },
        admin,
        teams
      )
    ).toEqual({
      veto: withActions(snap(), [step]),
      audit: { actionType: 'match_veto_admin_step', details: { step } },
    })
  })

  it('does not audit an admin acting on their own team turn', () => {
    const captainAdmin = { teamId: 'a', captainTeamId: 'a', isAdmin: true }
    const result = reduceVeto(
      snap(),
      { op: 'act', revision: 0, runId: 'run', choice: { map: 'Haven' } },
      captainAdmin,
      teams
    )
    expect(result).toMatchObject({ audit: null })
  })

  it('undoes the last manual action and its automatic decider together', () => {
    const manual: VetoActionRow = {
      order: 0,
      kind: 'ban',
      teamId: 'a',
      map: 'Haven',
      side: null,
      byAdmin: false,
      auto: false,
    }
    const decider: VetoActionRow = { ...manual, order: 1, kind: 'decider', map: 'Bind', auto: true }
    const open = snap({ bestOf: 1, pool: ['Haven', 'Bind'], actions: [manual, decider] })
    const undo = { op: 'undo', revision: 0, runId: 'run' } as const
    expect(reduceVeto(open, undo, captain, teams)).toEqual({
      status: 403,
      error: 'Only admins can undo or reset the veto.',
    })
    expect(reduceVeto(open, undo, admin, teams)).toEqual({
      veto: withActions(open, []),
      audit: { actionType: 'match_veto_undo', details: { step: manual } },
    })
    expect(reduceVeto(snap(), undo, admin, teams)).toEqual({
      status: 400,
      error: 'Nothing to undo.',
    })
  })

  it('lets a captain assign their own stand-in and audits admin removal', () => {
    const command = { op: 'standin', revision: 0, teamId: 'a', profileId: 'player' } as const
    const open = snap()
    const assigned = { ...open, prep: { ...open.prep, standIns: { a: 'player' } } }
    expect(reduceVeto(open, command, captain, teams)).toEqual({ veto: assigned, audit: null })
    const remove = { ...command, profileId: null }
    expect(reduceVeto(assigned, remove, admin, teams)).toEqual({
      veto: open,
      audit: { actionType: 'match_veto_standin', details: remove },
    })
    expect(reduceVeto(open, command, { ...captain, captainTeamId: null }, teams)).toEqual({
      status: 403,
      error: "Only the team's captain or an admin can name a stand-in.",
    })
  })
})

it.each([2, 4, 6, 8, 10])(
  'assigns the chosen team the first manual action with %i maps',
  (size) => {
    const snap: VetoSnapshot = {
      bestOf: 1,
      pool: Array.from({ length: size }, (_, i) => `Map ${i}`),
      notice: null,
      prep: { ready: ['a', 'b'], standIns: {}, coinWinnerId: 'a' },
      run: null,
    }
    const result = reduceVeto(
      snap,
      { op: 'first', revision: 0, firstTeamId: 'b' },
      { teamId: 'a', captainTeamId: 'a', isAdmin: false },
      ['a', 'b']
    )
    if ('error' in result) throw new Error(result.error)
    expect(vetoView(result.veto).current?.teamId).toBe('b')
  }
)
