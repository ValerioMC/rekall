import { describe, expect, it } from 'vitest'
import { codexEffortOptions, codexModelTakesEffort } from '@/features/codex/lib/codex-model-choices'
import type { CodexModel } from '@/features/codex/model/codex'

const CATALOG: readonly CodexModel[] = [
  {
    model: 'gpt-5-codex',
    displayName: 'GPT-5 Codex',
    supportedReasoningEfforts: [{ reasoningEffort: 'medium' }, { reasoningEffort: 'xhigh' }]
  }
]

describe('codex effort choices', () => {
  it('offers the default and the levels the listed model takes', () => {
    expect(codexEffortOptions(CATALOG, 'gpt-5-codex', 'default')).toEqual([
      { value: 'default', label: 'Account default' },
      { value: 'medium', label: 'Medium' },
      { value: 'xhigh', label: 'Extra high' }
    ])
  })

  it('keeps a saved level selectable for a model the list does not have', () => {
    expect(codexEffortOptions(CATALOG, 'gpt-retired', 'high')).toEqual([
      { value: 'default', label: 'Account default' },
      { value: 'high', label: 'high' }
    ])
  })

  it('drops a saved level the listed model does not take', () => {
    expect(codexEffortOptions(CATALOG, 'gpt-5-codex', 'low').map((option) => option.value)).toEqual(['default', 'medium', 'xhigh'])
  })

  it('says whether a model takes a level, and that an unlisted one takes none', () => {
    expect(codexModelTakesEffort(CATALOG, 'gpt-5-codex', 'xhigh')).toBe(true)
    expect(codexModelTakesEffort(CATALOG, 'gpt-5-codex', 'low')).toBe(false)
    expect(codexModelTakesEffort(CATALOG, 'gpt-retired', 'xhigh')).toBe(false)
  })
})
