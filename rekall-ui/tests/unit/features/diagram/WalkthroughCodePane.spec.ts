import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import CodeFileView from '@/features/diagram/components/walkthrough/CodeFileView.vue'
import WalkthroughCodePane from '@/features/diagram/components/walkthrough/WalkthroughCodePane.vue'
import { ApiError } from '@/api/client'
import { callTreeOf } from '@/features/diagram/lib/call-tree'
import { driftOnSheet, type SheetDrift } from '@/features/diagram/lib/link-drift'
import { walkthroughBeats } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { SequenceScene } from '@/features/diagram/lib/scene/sequence-scene'
import type { CodeLinks, DiagramDrift, LinkDriftKind, SourceExcerpt } from '@/features/diagram/model/diagram'
import type { DiagramId } from '@/model/branded'

const fetchSourceFile = vi.fn()
vi.mock('@/features/diagram/api/diagrams.api', () => ({ fetchSourceFile: (...args: unknown[]) => fetchSourceFile(...args) }))

const SCENE: SequenceScene = {
  participants: [
    { id: 'C', label: 'OrderController', isActor: false },
    { id: 'S', label: 'OrderService', isActor: false },
    { id: 'DB', label: 'Postgres', isActor: false }
  ],
  boxes: [],
  autonumber: false,
  steps: [
    { type: 'message', number: 1, from: 'C', to: 'S', text: 'place(order)', line: 'solid', head: 'arrow' },
    { type: 'message', number: 2, from: 'S', to: 'DB', text: 'insert(order)', line: 'solid', head: 'arrow' },
    { type: 'message', number: 3, from: 'DB', to: 'S', text: 'id', line: 'dashed', head: 'arrow' },
    { type: 'message', number: 4, from: 'S', to: 'S', text: 'audit', line: 'solid', head: 'arrow' }
  ]
}

const BEATS = walkthroughBeats(SCENE, callTreeOf(SCENE), { external: ['DB'], loops: {}, messages: { '#1': { explain: 'The service owns the transaction.', input: null, output: null, opens: null, raisedAt: null } } })

const LINKS: CodeLinks = {
  '#1': [{ file: 'src/service.rs', startLine: 3, endLine: 5, symbol: 'OrderService::place' }],
  '#2': [{ file: 'src/db.rs', startLine: 2, endLine: 2, symbol: 'insert' }]
}

function file(name: string, lines: readonly string[]): SourceExcerpt {
  return { file: name, language: 'rust', highlightStart: null, highlightEnd: null, totalLines: lines.length, lines: lines.map((text, index) => ({ number: index + 1, text })), truncated: false, outOfRange: false }
}

const FILES: Record<string, SourceExcerpt> = {
  'src/service.rs': file('src/service.rs', ['use db;', '', 'fn place(order: Order) {', '    insert(order);', '}', '']),
  'src/db.rs': file('src/db.rs', ['// the table', 'fn insert(order: Order) {}'])
}

const FRESH: SheetDrift = new Map()

describe('revealing source lines', () => {
  afterEach(() => {
    delete document.documentElement.dataset.motion
    vi.restoreAllMocks()
  })

  it.each([
    { motion: 'full', keyboardStepping: false, behavior: 'smooth' },
    { motion: 'full', keyboardStepping: true, behavior: 'instant' },
    { motion: 'reduced', keyboardStepping: false, behavior: 'instant' }
  ])('uses $behavior with $motion motion and keyboard stepping $keyboardStepping', async ({ motion, keyboardStepping, behavior }) => {
    document.documentElement.dataset.motion = motion
    const scroll = vi.spyOn(HTMLElement.prototype, 'scrollTo')
    const excerpt = file('src/service.rs', Array.from({ length: 200 }, () => 'fn run() {}'))
    const wrapper = mount(CodeFileView, {
      props: { excerpt, start: 5, end: 5, tone: null, methods: new Map(), position: 0 }
    })
    expect(scroll).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' })

    await wrapper.setProps({ start: 100, end: 102, position: 1, keyboardStepping })
    await flushPromises()

    expect(scroll).toHaveBeenLastCalledWith({ top: expect.any(Number), behavior })
    wrapper.unmount()
  })
})

function driftOf(kind: LinkDriftKind): SheetDrift {
  const drift: DiagramDrift = {
    diagramId: 'd1' as DiagramId,
    status: 'DRIFTED',
    commitHash: 'c8bce30aa',
    currentHead: '4e1d0a2bb',
    canRelinkLines: kind.type === 'SHIFTED',
    driftedLinks: [{ sheet: 0, key: '#1', sourceIndex: 0, file: 'src/service.rs', startLine: 3, endLine: 5, symbol: 'OrderService::place', kind }]
  }
  return driftOnSheet(drift, 0)
}

function pane(position: number, drift: SheetDrift = FRESH, onScenario = false) {
  return mount(WalkthroughCodePane, {
    props: { diagramId: 'd1' as DiagramId, beats: BEATS, position, onScenario, links: LINKS, drift, since: 'c8bce30' }
  })
}

describe('the docked code pane', () => {
  beforeEach(() => {
    fetchSourceFile.mockReset()
    fetchSourceFile.mockImplementation(async (_id: DiagramId, name: string) => FILES[name])
  })

  it('opens the file of the step, whole, with its lines marked, its own files first and the others folded', async () => {
    const wrapper = pane(0)
    await flushPromises()

    expect(fetchSourceFile).toHaveBeenCalledWith('d1', 'src/service.rs')
    expect(wrapper.find('[data-testid="code-step-group"]').text()).toBe('This step · 1')
    const tabs = wrapper.findAll('[data-testid="code-tab"]')
    expect(tabs.map((tab) => tab.text())).toEqual(['service.rs 1'])
    expect(tabs[0]!.attributes('aria-selected')).toBe('true')
    await wrapper.find('[data-testid="code-all-files"]').trigger('click')
    expect(wrapper.findAll('[data-testid="code-tab"]').map((tab) => tab.text())).toEqual(['service.rs 1', 'db.rs 1'])
    const marked = wrapper.findAll('.code-line.is-marked').map((line) => line.attributes('data-line'))
    expect(marked).toEqual(['3', '4', '5'])
    expect(wrapper.find('[data-testid="code-crumbs"]').text()).toContain('OrderService::place')
    expect(wrapper.find('[data-testid="code-crumbs"]').text()).toContain('L3–5')
    expect(wrapper.find('[data-testid="link-drift-note"]').exists()).toBe(false)
  })

  it('walks to the step a clicked method belongs to', async () => {
    const wrapper = pane(0)
    await flushPromises()

    const links = wrapper.findAll('[data-testid="code-link"]')
    expect(links.map((link) => link.text())).toEqual(['place', 'insert'])
    await links[1]!.trigger('click')

    expect(wrapper.emitted('walk')).toEqual([[1]])
  })

  it('walks to the first step of a file whose tab is picked', async () => {
    const wrapper = pane(0)
    await flushPromises()

    await wrapper.find('[data-testid="code-all-files"]').trigger('click')
    await wrapper.findAll('[data-testid="code-tab"]')[1]!.trigger('click')

    expect(wrapper.emitted('walk')).toEqual([[1]])
  })

  it('waits for the first step, and says so when a step is not linked to the code', async () => {
    expect(pane(0, FRESH, true).find('[data-testid="code-waiting"]').exists()).toBe(true)
    const wrapper = pane(2)
    await flushPromises()

    expect(wrapper.find('[data-testid="code-unlinked"]').exists()).toBe(true)
    expect(fetchSourceFile).not.toHaveBeenCalled()
  })

  it('shows why the code could not be read', async () => {
    fetchSourceFile.mockRejectedValueOnce(new ApiError(400, 'This diagram\'s project has no folder.', 'c1'))
    const wrapper = pane(0)
    await flushPromises()

    expect(wrapper.find('[data-testid="code-failure"]').text()).toContain('has no folder')
  })

  it('marks a shifted link at its new lines and says where it was stored', async () => {
    const wrapper = pane(0, driftOf({ type: 'SHIFTED', startLine: 4, endLine: 6 }))
    await flushPromises()

    expect(wrapper.findAll('.code-line.is-marked').map((line) => line.attributes('data-line'))).toEqual(['4', '5', '6'])
    expect(wrapper.find('[data-testid="code-crumbs"]').text()).toContain('L4–6')
    expect(wrapper.find('[data-testid="link-drift-note"]').text()).toBe('Stored as L3–5 at c8bce30. The same code is now at L4–6, unchanged.')
    expect(wrapper.findAll('[data-testid="code-tab-drift"]')).toHaveLength(1)
  })

  it('warns in the note and the gutter when the code inside a span changed', async () => {
    const wrapper = pane(0, driftOf({ type: 'MODIFIED' }))
    await flushPromises()

    expect(wrapper.find('[data-testid="link-drift-note"]').text()).toContain('The code inside L3–5 changed since c8bce30')
    expect(wrapper.find('[data-testid="code-file"]').classes()).toContain('drift-changed')
  })
})
