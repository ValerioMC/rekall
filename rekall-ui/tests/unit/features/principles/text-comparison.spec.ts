import { describe, expect, it } from 'vitest'
import { compareTexts, type TextRun } from '@/features/principles/lib/text-comparison'

function marked(runs: readonly TextRun[]): string[] {
  return runs.filter((run) => run.marked).map((run) => run.text.trim())
}

function plain(runs: readonly TextRun[]): string {
  return runs.map((run) => run.text).join('')
}

describe('comparing two texts of a principle', () => {
  it('marks on each side only what the other lacks', () => {
    const { here, file } = compareTexts('Never call unwrap on input.', 'Never call unwrap on input or stored data.')

    expect(marked(here)).toEqual([])
    expect(marked(file)).toEqual(['or stored data'])
    expect(plain(file)).toBe('Never call unwrap on input or stored data.')
  })

  it('reads code spans and fences as code, without their backticks', () => {
    const { here, file } = compareTexts('Use `expect`.', 'Use `unwrap`.\n\n```rust\nlet a = 1;\n```')

    expect(here.find((run) => run.code)).toEqual({ text: 'expect', code: true, marked: true })
    expect(file.filter((run) => run.code).map((run) => run.text)).toEqual(['unwrap', 'let a = 1;'])
    expect(plain(file)).not.toContain('`')
  })

  it('compares line by line when the texts are too long for words', () => {
    const long = Array.from({ length: 900 }, (_, index) => `line ${index} here`).join('\n')

    expect(marked(compareTexts(long, `${long}\nlast one`).file)).toEqual(['last one'])
  })

  it('gives no run for an empty text', () => {
    expect(compareTexts('', 'Something').here).toEqual([])
  })
})
