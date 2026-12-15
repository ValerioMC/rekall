import { describe, expect, it } from 'vitest'
import { countChecks, splitGuide } from '@/features/steps/lib/split-guide'

const WRITTEN_GUIDE = [
  '**The idea.** A step can show who has to sign it off.',
  '',
  '**Scenario.** You set Dana as reviewer of step 3.',
  '',
  '**How and why.** The row shows a badge.',
  '',
  '**What to check.**',
  '- Type Dana: the row reads "needs sign-off by Dana".',
  '- Press Sign off: the claim goes through.'
].join('\n')

describe('splitting a guide by its lead-ins', () => {
  it('takes the idea and the checks out and keeps the rest, in order, as the body', () => {
    const parts = splitGuide(WRITTEN_GUIDE)

    expect(parts.idea).toBe('A step can show who has to sign it off.')
    expect(parts.checks).toBe('- Type Dana: the row reads "needs sign-off by Dana".\n- Press Sign off: the claim goes through.')
    expect(parts.body).toBe('**Scenario.** You set Dana as reviewer of step 3.\n\n**How and why.** The row shows a badge.')
  })

  it('ends the checks at the next bold lead-in', () => {
    const parts = splitGuide('**What to check.**\n- Open the row.\n\n**Note.** Nothing else.')

    expect(parts.checks).toBe('- Open the row.')
    expect(parts.body).toBe('**Note.** Nothing else.')
  })

  it('reads an idea that continues on the next line, and one whose lead-in stands alone', () => {
    expect(splitGuide('**The idea.** One drag\nbecomes one request.\n\nMore.').idea).toBe('One drag becomes one request.')
    expect(splitGuide('**The idea.**\n\nOne drag becomes one request.\n\nMore.')).toMatchObject({ idea: 'One drag becomes one request.', body: 'More.' })
  })

  it('works with only one of the lead-ins', () => {
    expect(splitGuide('**The idea.** Only this.\n\n**Scenario.** More.')).toEqual({ idea: 'Only this.', body: '**Scenario.** More.', checks: null })
    expect(splitGuide('Text first.\n\n**What to check.** Open it.')).toEqual({ idea: null, body: 'Text first.', checks: 'Open it.' })
  })

  it('returns a guide with neither lead-in whole, as the body', () => {
    const old = '**Scenario.** In the Plan tab you drag a step.\n\n- one\n- two\n'

    expect(splitGuide(old)).toEqual({ idea: null, body: old, checks: null })
    expect(splitGuide('')).toEqual({ idea: null, body: '', checks: null })
  })

  it('ignores a lead-in with nothing after it', () => {
    const empty = '**The idea.**\n\n**Scenario.** Text.'

    expect(splitGuide(empty)).toEqual({ idea: null, body: empty, checks: null })
  })

  it('ignores lead-in text inside a code block', () => {
    const fenced = ['Intro.', '```md', '**The idea.** Not an idea.', '**What to check.** Not a check.', '```'].join('\n')

    expect(splitGuide(fenced)).toEqual({ idea: null, body: fenced, checks: null })
  })

  it('keeps a diagram in the checks out of the lead-in search', () => {
    const parts = splitGuide('**The idea.** Idea.\n\n```mermaid\n**Not a lead-in.**\n```\n\n**What to check.**\n- Open it.')

    expect(parts.body).toBe('```mermaid\n**Not a lead-in.**\n```')
    expect(parts.checks).toBe('- Open it.')
  })
})

describe('counting the checks', () => {
  it('counts the items of a list and nothing for prose', () => {
    expect(countChecks('- one\n- two\n3. three')).toBe(3)
    expect(countChecks('Open it and look.')).toBe(0)
  })
})
