import { describe, expect, it } from 'vitest'
import { listedModelOptions } from '@/features/claude/lib/session-model-choices'

const LISTED = [{ model: 'gemini-pro', displayName: 'Gemini Pro' }]

describe('listed model choices', () => {
  it('offers the account default first, then the listed models by name', () => {
    expect(listedModelOptions(LISTED, 'default')).toEqual([
      { value: 'default', label: 'Account default' },
      { value: 'gemini-pro', label: 'Gemini Pro' }
    ])
  })

  it('keeps a saved model the list no longer has, as spelled', () => {
    expect(listedModelOptions(LISTED, 'gemini-retired').at(-1)).toEqual({ value: 'gemini-retired', label: 'gemini-retired' })
  })
})
