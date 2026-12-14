import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import DiagramDriftBar from '@/features/diagram/components/drift/DiagramDriftBar.vue'
import DriftChip from '@/features/diagram/components/drift/DriftChip.vue'
import StepValues from '@/features/diagram/components/walkthrough/StepValues.vue'
import WalkthroughOutline from '@/features/diagram/components/walkthrough/WalkthroughOutline.vue'
import WalkthroughParagraph from '@/features/diagram/components/walkthrough/WalkthroughParagraph.vue'
import { callTreeOf } from '@/features/diagram/lib/call-tree'
import { driftOnSheet } from '@/features/diagram/lib/link-drift'
import { changedSince, fieldsOf } from '@/features/diagram/lib/walkthrough/step-values'
import { searchBeats } from '@/features/diagram/lib/walkthrough/walkthrough-search'
import { walkthroughBeats, walkthroughChapters } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { SequenceScene } from '@/features/diagram/lib/scene/sequence-scene'
import type { CodeLinks, DiagramDrift, Walkthrough, WalkthroughChapter } from '@/features/diagram/model/diagram'
import type { DiagramId } from '@/model/branded'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/features/diagram/api/walkthrough-notes.api', () => ({ fetchWalkthroughNotes: () => Promise.resolve([]) }))
beforeEach(() => setActivePinia(createPinia()))


const SCENE: SequenceScene = {
  participants: [
    { id: 'U', label: 'Browser', isActor: true },
    { id: 'S', label: 'TimelineService', isActor: false },
    { id: 'D', label: 'DataConnector', isActor: false }
  ],
  boxes: [],
  autonumber: false,
  steps: [
    { type: 'message', number: 1, from: 'U', to: 'S', text: 'query(period)', line: 'solid', head: 'arrow' },
    { type: 'message', number: 2, from: 'S', to: 'D', text: 'page(offset)', line: 'solid', head: 'arrow' },
    { type: 'message', number: 3, from: 'S', to: 'U', text: '401', line: 'solid', head: 'arrow' }
  ]
}
const WORDS: Walkthrough = {
  external: ['D'],
  loops: {},
  messages: {
    '#1': { explain: 'Checks XMM access first.', input: 'start=2026-04-25; end=2026-04-26', output: null, opens: null, raisedAt: null },
    '#2': { explain: 'Pages by OFFSET.', input: 'start=2026-04-25T00:00Z, limit=1000, offset=0', output: 'rows=[1, 2]; next=none', opens: null, raisedAt: null }
  }
}
const LINKS: CodeLinks = {
  '#2': [
    { file: 'src/timeline/telecommands.py', startLine: 10, endLine: 30, symbol: 'page' },
    { file: 'src/connector/client.py', startLine: 4, endLine: 9, symbol: 'query' }
  ]
}
const BEATS = walkthroughBeats(SCENE, callTreeOf(SCENE), WORDS)
const CHAPTERS: WalkthroughChapter[] = [
  { title: 'Submit', summary: '.', sheet: 0, fromMessage: 1, toMessage: 1, kind: 'story', variants: [], differences: [] },
  { title: 'Read', summary: '.', sheet: 0, fromMessage: 2, toMessage: 2, kind: 'story', variants: [], differences: [] },
  { title: 'Refused', summary: '.', sheet: 0, fromMessage: 3, toMessage: 3, kind: 'failure', variants: [], differences: [] }
]

describe('step values', () => {
  it('reads fields cut at the top level, keeping brackets and free text whole', () => {
    expect(fieldsOf('start=2026-04-25T00:00Z, limit=1000, ids=[1, 2]; cursor=none')).toEqual([
      { name: 'start', value: '2026-04-25T00:00Z' },
      { name: 'limit', value: '1000' },
      { name: 'ids', value: '[1, 2]' },
      { name: 'cursor', value: 'none' }
    ])
    expect(fieldsOf('{ sku: "A-7", qty: 2 }')).toEqual([{ name: null, value: '{ sku: "A-7", qty: 2 }' }])
    expect(fieldsOf(null)).toEqual([])
  })

  it('marks a field whose value differs from the step before', () => {
    const changed = changedSince(fieldsOf('start=b; limit=1000; offset=0'), fieldsOf('start=a; limit=1000'))
    expect([...changed]).toEqual([['start', 'a']])
  })

  it('shows one row per field and the changed mark, and free text as before', () => {
    const wrapper = mount(StepValues, { props: { motion: 'call', input: 'start=b; limit=1000', output: 'An order', previousInput: 'start=a' } })
    expect(wrapper.findAll('[data-testid="value-fields"] p').map((row) => row.text())).toEqual(['startb changed', 'limit1000'])
    expect(wrapper.find('[data-testid="value-changed"]').attributes('title')).toBe('was a')
    expect(wrapper.text()).toContain('An order')
  })
})

describe('the walkthrough search', () => {
  it('finds steps by their call, words, values and files, in order', () => {
    expect(searchBeats(BEATS, LINKS, 'offset').map((hit) => [hit.key, hit.field])).toEqual([['#2', 'call']])
    expect(searchBeats(BEATS, LINKS, 'xmm')[0]).toMatchObject({ key: '#1', field: 'explains', match: 'XMM' })
    expect(searchBeats(BEATS, LINKS, 'client.py')[0]).toMatchObject({ key: '#2', field: 'files' })
    expect(searchBeats(BEATS, LINKS, '  ')).toEqual([])
  })
})

describe('the outline', () => {
  function outline(chapter: number, depth = 1) {
    return mount(WalkthroughOutline, { props: { chapters: walkthroughChapters(BEATS, CHAPTERS, 0), chapter, beats: BEATS, links: LINKS, depth } })
  }

  it('shows a segment per chapter, the one being read, and jumps to one', async () => {
    const wrapper = outline(1)
    const segments = wrapper.findAll('[data-testid="outline-segment"]')
    expect(segments.map((segment) => segment.text())).toEqual(['1', '2', '!'])
    expect(segments[1]!.attributes('aria-current')).toBe('step')
    expect(wrapper.find('[data-testid="outline-current"]').text()).toBe('Read')
    await segments[2]!.trigger('click')
    expect(wrapper.emitted('go')).toEqual([[2]])
  })

  it('plays the first hit on Enter and clears the search', async () => {
    const wrapper = outline(0)
    const field = wrapper.find('[data-testid="outline-search"]')
    await field.setValue('offset')
    expect(wrapper.findAll('[data-testid="outline-hit"]')).toHaveLength(1)
    await field.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('go')).toEqual([[1]])
    expect((field.element as HTMLInputElement).value).toBe('')
  })

  it('leads back to the main sequence from a call stepped into', async () => {
    const wrapper = outline(0, 2)
    await wrapper.find('[data-testid="outline-leave"]').trigger('click')
    expect(wrapper.emitted('leave')).toHaveLength(1)
  })
})

describe('the files of a step', () => {
  it('lists every file the step cites, and opens one from the step being read', async () => {
    const wrapper = mount(WalkthroughParagraph, {
      props: { beat: BEATS[1]!, index: 1, active: true, played: false, sources: LINKS['#2']!, drift: driftOnSheet(null, 0), labels: new Map(), external: new Set<string>(), opensTitle: null }
    })
    const files = wrapper.findAll('[data-testid="paragraph-where"] button')
    expect(files.map((file) => file.text())).toEqual(['telecommands.py · L10–30', 'client.py · L4–9'])
    await files[1]!.trigger('click')
    expect(wrapper.emitted('openFile')).toEqual([['src/connector/client.py']])
  })
})

describe('an unverified walkthrough', () => {
  const UNVERIFIED: DiagramDrift = { diagramId: 'd1' as DiagramId, status: 'UNVERIFIED', commitHash: null, currentHead: '4e1d0a2', canRelinkLines: false, driftedLinks: [] }

  it('says so in the header', () => {
    expect(mount(DriftChip, { props: { tone: null, unverified: true } }).text()).toBe('Unverified')
  })

  it('explains why and offers to reconcile', async () => {
    const bar = (drift: DiagramDrift) => mount(DiagramDriftBar, { props: { drift, outdatedFormat: false, reconcilingOn: null, relinking: false, refusal: null } })
    const uncommitted = bar(UNVERIFIED)
    expect(uncommitted.text()).toContain('Written over code nobody had committed.')
    await uncommitted.find('[data-testid="drift-reconcile"]').trigger('click')
    expect(uncommitted.emitted('reconcile')).toHaveLength(1)
    expect(bar({ ...UNVERIFIED, commitHash: 'c8bce30aa' }).text()).toContain('cannot read the project folder')
    expect(bar({ ...UNVERIFIED, status: 'FRESH' }).find('[data-testid="drift-bar"]').exists()).toBe(false)
  })
})
