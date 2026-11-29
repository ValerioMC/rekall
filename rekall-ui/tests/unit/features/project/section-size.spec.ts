import { describe, expect, it } from 'vitest'
import { compactTokens, estimatedTokens } from '@/features/project/lib/section-size'

describe('the size of a section', () => {
  it('estimates a token for every four characters, rounding up', () => {
    expect(estimatedTokens(62_410)).toBe(15_603)
    expect(estimatedTokens(1)).toBe(1)
  })

  it('shows tokens in the shortest readable form', () => {
    expect(compactTokens(950)).toBe('950')
    expect(compactTokens(15_603)).toBe('15.6k')
  })
})
