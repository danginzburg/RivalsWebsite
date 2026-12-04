import { describe, expect, it } from 'vitest'
import {
  applyRotation,
  mergeRotationIntoPool,
  outOfRotation,
  resolveMapPoolMode,
  resolveRetiredMaps,
  resolveVetoPool,
  sanitizeMapPool,
} from './mapPool'

describe('mergeRotationIntoPool', () => {
  it('adds new rotation maps and keeps maps that rotated out', () => {
    const pool = ['Bind', 'Split', 'Haven']
    const rotation = ['Bind', 'Haven', 'Summit']
    expect(mergeRotationIntoPool(pool, rotation)).toEqual(['Bind', 'Split', 'Haven', 'Summit'])
  })

  it('ignores case duplicates', () => {
    expect(mergeRotationIntoPool(['Bind'], ['bind', 'Lotus'])).toEqual(['Bind', 'Lotus'])
  })
})

describe('resolveMapPoolMode', () => {
  it('treats seasons without a mode as custom', () => {
    expect(resolveMapPoolMode({})).toBe('custom')
    expect(resolveMapPoolMode(null)).toBe('custom')
    expect(resolveMapPoolMode({ map_pool_mode: 'competitive' })).toBe('competitive')
  })
})

describe('sanitizeMapPool', () => {
  it('drops blanks and non-strings', () => {
    expect(sanitizeMapPool([' Bind ', '', 3, 'Haven'])).toEqual(['Bind', 'Haven'])
  })
})

describe('applyRotation', () => {
  it('retires maps that left the rotation and keeps them in the pool', () => {
    expect(applyRotation(['Bind', 'Split', 'Haven'], ['Bind', 'Haven', 'Summit'])).toEqual({
      pool: ['Bind', 'Split', 'Haven', 'Summit'],
      retired: ['Split'],
    })
  })

  it('restores a map that comes back', () => {
    expect(applyRotation(['Bind', 'Split'], ['Bind', 'Split']).retired).toEqual([])
  })
})

describe('resolveVetoPool', () => {
  it('drops retired maps, matching names loosely', () => {
    const metadata = { map_pool: ['Bind', 'Split', 'Haven'], map_pool_retired: ['split'] }
    expect(resolveVetoPool(metadata)).toEqual(['Bind', 'Haven'])
    expect(resolveRetiredMaps(metadata)).toEqual(['Split'])
  })

  it('ignores retired maps that are not in the pool', () => {
    const metadata = { map_pool: ['Bind'], map_pool_retired: ['Breeze'] }
    expect(resolveRetiredMaps(metadata)).toEqual([])
    expect(resolveVetoPool(metadata)).toEqual(['Bind'])
  })

  it('is the whole pool for seasons saved before retiring existed', () => {
    expect(resolveVetoPool({ map_pool: ['Bind', 'Haven'] })).toEqual(['Bind', 'Haven'])
  })
})

describe('outOfRotation', () => {
  it('flags maps outside the ranked rotation', () => {
    expect(outOfRotation(['Bind', 'Breeze', 'Icebox'], ['bind', 'ICEBOX'])).toEqual(['Breeze'])
  })
})
