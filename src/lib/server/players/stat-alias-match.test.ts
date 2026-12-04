import { describe, expect, it } from 'vitest'
import { compactName, compareNames, escapeLike, statNameBase } from './stat-alias-match'

describe('statNameBase', () => {
  it('drops the tag, trims and lower-cases', () => {
    expect(statNameBase('  Ninjas Low Taper#FQDE ')).toBe('ninjas low taper')
    expect(statNameBase('Andwier')).toBe('andwier')
    expect(statNameBase(null)).toBe('')
  })
})

describe('compareNames', () => {
  it('treats punctuation, spacing and case as equal', () => {
    expect(compactName('the_dark_omen.')).toBe('thedarkomen')
    expect(compareNames('the_dark_omen.', 'thedarkomen')).toBe('exact')
    expect(compareNames('mr.basil', 'MR.BASIL')).toBe('exact')
  })

  it('finds containment and near-misses', () => {
    expect(compareNames('edie#HIM', 'Edieuniverse')).toBe('similar')
    expect(compareNames('ykcul2x', 'ykcul')).toBe('similar')
    expect(compareNames('picklesdl', 'picklesvl')).toBe('similar')
  })

  it('ignores short and unrelated names', () => {
    expect(compareNames('ab', 'ab')).toBeNull()
    expect(compareNames('Ninjas Low Taper', 'Andwier')).toBeNull()
    expect(compareNames('Goose', 'Gnome')).toBeNull()
    // Three letters inside a longer name is chance, not evidence.
    expect(compareNames('red', 'redseaninja')).toBeNull()
  })
})

describe('escapeLike', () => {
  it('escapes LIKE wildcards', () => {
    expect(escapeLike('Sfui_')).toBe('Sfui\\_')
    expect(escapeLike('100%')).toBe('100\\%')
  })
})
