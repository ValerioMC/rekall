import { describe, expect, it, vi } from 'vitest'
import { highlightLine, highlighterReady } from '@/features/diagram/lib/code-highlight'

describe('a line of code in a diagram excerpt', () => {
  it('reads as plain text until highlight.js has arrived, then in colour', async () => {
    expect(highlightLine('const answer = 42', 'typescript')).toEqual([{ text: 'const answer = 42', classes: '' }])

    await vi.waitFor(() => expect(highlighterReady()).toBe(true))

    const tokens = highlightLine('const answer = 42', 'typescript')
    expect(tokens.map((token) => token.text).join('')).toBe('const answer = 42')
    expect(tokens).toContainEqual({ text: 'const', classes: 'hljs-keyword' })
  })

  it('stays plain for a line with no language, without asking for highlight.js', () => {
    expect(highlightLine('just words', null)).toEqual([{ text: 'just words', classes: '' }])
  })
})
