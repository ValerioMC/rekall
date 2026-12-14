import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import WalkthroughChapterSection from '@/features/diagram/components/walkthrough/WalkthroughChapterSection.vue'
import { callTreeOf } from '@/features/diagram/lib/call-tree'
import { driftOnSheet } from '@/features/diagram/lib/link-drift'
import { siblingSheets } from '@/features/diagram/lib/walkthrough/sibling-sheets'
import { replaceSheet, startAt, enter } from '@/features/diagram/lib/walkthrough/walkthrough-cursor'
import { siblingNumbers, variantOfBeat, walkthroughBeats, walkthroughChapters, type BeatChapter } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { SequenceMessage, SequenceScene } from '@/features/diagram/lib/scene/sequence-scene'
import type { DiagramExplanation, DiagramSheet, Walkthrough, WalkthroughChapter } from '@/features/diagram/model/diagram'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/features/diagram/api/walkthrough-notes.api', () => ({ fetchWalkthroughNotes: () => Promise.resolve([]) }))
beforeEach(() => setActivePinia(createPinia()))


function call(number: number, to: string, text: string): SequenceMessage {
  return { type: 'message', number, from: 'S', to, text, line: 'solid', head: 'arrow' }
}

const SCENE: SequenceScene = {
  participants: [
    { id: 'U', label: 'Browser', isActor: true },
    { id: 'S', label: 'TimelineService', isActor: false },
    { id: 'A', label: 'Uberlog', isActor: false },
    { id: 'B', label: 'Telecommands', isActor: false }
  ],
  boxes: [],
  autonumber: false,
  steps: [
    { type: 'message', number: 1, from: 'U', to: 'S', text: 'query(period)', line: 'solid', head: 'arrow' },
    { type: 'fragment-start', kind: 'loop', label: 'each page' },
    call(2, 'A', 'page(cursor)'),
    { type: 'fragment-end' },
    call(3, 'A', 'map(rows)'),
    call(4, 'B', 'page(offset)'),
    call(5, 'B', 'map(rows)'),
    { type: 'fragment-start', kind: 'alt', label: 'not signed in' },
    call(6, 'U', '401'),
    { type: 'fragment-end' }
  ]
}

const WORDS: Walkthrough = {
  external: [],
  loops: { '#2': { passes: 3, note: '1,000 + 1,000 + 624 rows' } },
  messages: {
    '#2': { explain: 'Pages by cursor.', input: null, output: null, opens: 1, raisedAt: null },
    '#3': { explain: 'Maps each row to an event.', input: null, output: null, opens: null, raisedAt: null },
    '#4': { explain: 'Pages by OFFSET.', input: null, output: null, opens: 2, raisedAt: null },
    '#6': { explain: 'No session: refused.', input: null, output: '401', opens: null, raisedAt: '#1' }
  }
}

const READ: WalkthroughChapter = {
  title: 'Read each source',
  summary: 'Once per source.',
  sheet: 0,
  fromMessage: 2,
  toMessage: 5,
  kind: 'story',
  variants: [
    { name: 'Überlog', fromMessage: 2, toMessage: 3 },
    { name: 'Telecommands', fromMessage: 4, toMessage: 5 }
  ],
  differences: [{ topic: 'Paging', text: 'Keyset against OFFSET.', steps: ['#2', '#4'] }]
}
const FAIL: WalkthroughChapter = { title: 'When it goes wrong', summary: 'Refusals.', sheet: 0, fromMessage: 6, toMessage: 6, kind: 'failure', variants: [], differences: [] }

const BEATS = walkthroughBeats(SCENE, callTreeOf(SCENE), WORDS)
const CHAPTERS = walkthroughChapters(BEATS, [READ, FAIL], 0)
const READING = CHAPTERS[1]!

function section(chapter: BeatChapter, position: number) {
  return mount(WalkthroughChapterSection, {
    props: {
      chapter,
      chapterIndex: CHAPTERS.indexOf(chapter),
      number: 2,
      beats: BEATS,
      position,
      onScenario: false,
      links: {},
      drift: driftOnSheet(null, 0),
      labels: new Map(),
      external: new Set<string>(),
      opensTitle: null,
      sheetIndex: 0,
      words: WORDS.messages,
      glossed: new Map(),
      marks: [],
      previousInputs: []
    }
  })
}

describe('the beats of branches, loops and failures', () => {
  it('counts the passes of the loop a step sits in, and where a failure is raised', () => {
    expect(BEATS[1]!.loop).toEqual({ passes: 3, note: '1,000 + 1,000 + 624 rows' })
    expect(BEATS[2]!.loop).toBeNull()
    expect(BEATS[5]!.raisedAt).toBe('#1')
  })

  it('keeps a chapter with branches as one run, each branch with its own beats', () => {
    expect(READING.variants.map((variant) => variant.beats)).toEqual([
      [1, 2],
      [3, 4]
    ])
    expect(CHAPTERS[2]!.kind).toBe('failure')
    expect(variantOfBeat(READING, 3)).toBe(1)
    expect(variantOfBeat(READING, 0)).toBe(-1)
    expect(siblingNumbers(READING, BEATS[4]!, 4)).toEqual([3, 5])
  })
})

describe('a chapter with branches', () => {
  it('shows the first branch, with what differs, until the reading enters another', async () => {
    const wrapper = section(READING, 0)
    expect(wrapper.findAll('[data-testid="walkthrough-paragraph"]').map((paragraph) => paragraph.attributes('data-beat'))).toEqual(['1', '2'])
    expect(wrapper.find('[data-testid="chapter-differences"]').text()).toContain('Keyset against OFFSET.')
    expect(wrapper.find('[data-testid="paragraph-loop"]').text()).toContain('3 passes · 1,000 + 1,000 + 624 rows')
    await wrapper.findAll('[data-testid="chapter-variants"] button')[1]!.trigger('click')
    await wrapper.find('[data-testid="chapter-differences"] [data-testid="step-chip"]').trigger('click')
    expect(wrapper.emitted('go')).toEqual([[3], [1]])
  })

  it('follows the step being read, and lets a quiet branch read the first one where it says nothing', () => {
    const wrapper = section(READING, 3)
    expect(wrapper.findAll('[data-testid="chapter-variants"] button').map((button) => button.attributes('aria-pressed'))).toEqual(['false', 'true'])
    const [offset, map] = wrapper.findAll('[data-testid="walkthrough-paragraph"]')
    expect(offset!.find('[data-testid="paragraph-variant"]').text()).toBe('differs by branch')
    expect(map!.text()).toContain('Maps each row to an event.')
    expect(map!.find('[data-testid="paragraph-variant"]').text()).toBe('same in every branch')
    expect(map!.text()).toContain('also #3')
  })
})

describe('a failure chapter', () => {
  it('is marked as what goes wrong and plays the step that raises each failure', async () => {
    const wrapper = section(CHAPTERS[2]!, 5)
    expect(wrapper.find('.chapter-number').text()).toBe('!')
    await wrapper.find('[data-testid="paragraph-raised-at"] [data-testid="step-chip"]').trigger('click')
    expect(wrapper.emitted('go')).toEqual([[0]])
  })
})

describe('sibling sheets', () => {
  const SHEETS: DiagramSheet[] = [
    { kind: 'sequence', title: 'Timeline', mermaid: '', links: {}, walkthrough: WORDS },
    { kind: 'sequence', title: 'Uberlog pages', mermaid: '', links: {}, walkthrough: null },
    { kind: 'sequence', title: 'Telecommand pages', mermaid: '', links: {}, walkthrough: null }
  ]
  const EXPLANATION: DiagramExplanation = { answer: 'A.', provenance: null, invariants: [], chapters: [READ], terms: [], objects: [] }

  it('are the sheets the same call opens in every branch', () => {
    expect(siblingSheets(EXPLANATION, SHEETS, 2)).toEqual([
      { name: 'Überlog', sheet: 1 },
      { name: 'Telecommands', sheet: 2 }
    ])
    expect(siblingSheets(EXPLANATION, SHEETS, 0)).toEqual([])
  })

  it('swap the sheet on top and keep the callers', () => {
    const stack = enter(startAt(0), 1, 'page(cursor)')
    expect(replaceSheet(stack, 2)).toEqual([stack[0], { sheetIndex: 2, position: 0, via: 'page(cursor)' }])
  })
})
