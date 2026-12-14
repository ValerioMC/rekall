import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref, shallowRef } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import DiagramDriftBar from '@/features/diagram/components/drift/DiagramDriftBar.vue'
import DiagramCard from '@/features/diagram/components/gallery/DiagramCard.vue'
import WalkthroughSpine from '@/features/diagram/components/walkthrough/WalkthroughSpine.vue'
import WalkthroughWorkbench from '@/features/diagram/components/walkthrough/WalkthroughWorkbench.vue'
import { callTreeOf } from '@/features/diagram/lib/call-tree'
import { layoutSequence } from '@/features/diagram/lib/layout/sequence-layout'
import { driftOnSheet } from '@/features/diagram/lib/link-drift'
import { walkthroughBeats, walkthroughChapters } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import { SCENARIO, VEGA, summary } from './diagram.fixtures'
import type { SheetDrawing } from '@/features/diagram/lib/sheet-drawing'
import type { SequenceScene } from '@/features/diagram/lib/scene/sequence-scene'
import type { CodeLinks, Diagram, DiagramDrift, DiagramExplanation, LinkDrift, Walkthrough } from '@/features/diagram/model/diagram'
import type { DiagramId } from '@/model/branded'

vi.mock('@/features/diagram/api/walkthrough-notes.api', () => ({ fetchWalkthroughNotes: () => Promise.resolve([]) }))
beforeEach(() => setActivePinia(createPinia()))


const SCENE: SequenceScene = {
  participants: [
    { id: 'P', label: 'ProjectController', isActor: false },
    { id: 'B', label: 'CredentialBroker', isActor: false },
    { id: 'K', label: 'Keychain', isActor: false }
  ],
  boxes: [],
  autonumber: false,
  steps: [
    { type: 'message', number: 1, from: 'P', to: 'B', text: 'bind(gitub)', line: 'solid', head: 'arrow' },
    { type: 'message', number: 2, from: 'B', to: 'P', text: 'Binding', line: 'dashed', head: 'arrow' },
    { type: 'message', number: 3, from: 'P', to: 'B', text: 'open_session(terminal)', line: 'solid', head: 'arrow' },
    { type: 'message', number: 4, from: 'B', to: 'K', text: 'read(gitub)', line: 'solid', head: 'arrow' }
  ]
}

const WORDS: Walkthrough = {
  external: ['K'],
  loops: {},
  messages: {
    '#1': { explain: 'The project names the connection under a label.', input: null, output: 'Binding', opens: null, raisedAt: null },
    '#3': { explain: 'A terminal gets a token, never the secret.', input: null, output: null, opens: null, raisedAt: null }
  }
}

const EXPLANATION: DiagramExplanation = {
  answer: 'A connection is two things kept apart.\n\nIts credential lives only in the `SecretStore`.',
  provenance: null,
  invariants: [{ text: 'No database column holds a credential.', steps: [] }],
  terms: [],
  objects: [],
  chapters: [
    { title: 'Bind a shared connection', summary: 'Binding hands nothing to a session.', sheet: 0, fromMessage: 1, toMessage: 2, kind: 'story', variants: [], differences: [] },
    { title: 'Open a broker session', summary: 'A token per terminal.', sheet: 0, fromMessage: 3, toMessage: 4, kind: 'story', variants: [], differences: [] }
  ]
}

const LINKS: CodeLinks = {
  '#1': [{ file: 'src/connection/binding.rs', startLine: 3, endLine: 9, symbol: 'bind' }],
  '#3': [{ file: 'src/credential/broker.rs', startLine: 10, endLine: 20, symbol: 'open_session' }]
}

const BEATS = walkthroughBeats(SCENE, callTreeOf(SCENE), WORDS)

function walkthrough(explanation: DiagramExplanation | null): Diagram {
  return {
    ...summary('d1', VEGA),
    title: 'How connections work in Rekall',
    question: 'How do connections work in Rekall?',
    walkthrough: true,
    scenario: SCENARIO,
    explanation,
    sheets: [{ kind: 'sequence', title: 'Connections', mermaid: 'sequenceDiagram', links: LINKS, walkthrough: WORDS }]
  }
}

function drifted(links: readonly LinkDrift[], canRelinkLines: boolean): DiagramDrift {
  return { diagramId: 'd1' as DiagramId, status: 'DRIFTED', commitHash: 'c8bce30aa', currentHead: '4e1d0a2bb', canRelinkLines, driftedLinks: links }
}

const CHANGED: LinkDrift = { sheet: 0, key: '#3', sourceIndex: 0, file: 'src/credential/broker.rs', startLine: 10, endLine: 20, symbol: 'open_session', kind: { type: 'MODIFIED' } }
const SHIFTED: LinkDrift = { ...CHANGED, kind: { type: 'SHIFTED', startLine: 30, endLine: 40 } }

function spine(explanation: DiagramExplanation | null, drift: DiagramDrift | null = null, position = 0) {
  return mount(WalkthroughSpine, {
    props: {
      diagram: walkthrough(explanation),
      sheetIndex: 0,
      beats: BEATS,
      chapters: walkthroughChapters(BEATS, explanation?.chapters ?? [], 0),
      position,
      onScenario: false,
      links: LINKS,
      drift: driftOnSheet(drift, 0),
      labels: new Map(SCENE.participants.map((participant) => [participant.id, participant.label])),
      external: new Set(['K']),
      opensTitle: null,
      askedOn: 'task:RV-258'
    }
  })
}

describe('the explanation spine', () => {
  const RICHER: DiagramExplanation = {
    ...EXPLANATION,
    answer: 'A connection is bound once. [[chapter:1]]\n\nA terminal reads it through a `broker`. [[chapter:2]]',
    provenance: 'RV-120 · RV-258',
    invariants: [{ text: 'No database column holds a credential.', steps: ['#3'] }],
    terms: [{ term: 'broker', aliases: [], definition: 'Hands out short-lived sessions.' }],
    objects: [{ name: 'Binding', what: 'The label a project gives a connection.', example: 'gitub', runtime: 'module', createdAt: '#1', usedAt: [] }]
  }

  it('shows the history and links each answer paragraph to the chapter that expands it', async () => {
    const wrapper = spine(RICHER)
    expect(wrapper.find('[data-testid="spine-provenance"]').text()).toContain('RV-120 · RV-258')
    const links = wrapper.findAll('[data-testid="spine-chapter-link"]')
    expect(links.map((link) => link.text())).toEqual(['§1', '§2'])
    await links[1]!.trigger('click')
    expect(wrapper.emitted('go')).toEqual([[1]])
  })

  it('folds objects, linked rules and terms on a shelf, and plays the step a row names', async () => {
    const wrapper = spine(RICHER)
    expect(wrapper.find('[data-testid="spine-invariants"]').exists()).toBe(false)
    await wrapper.find('[data-testid="shelf-objects"]').trigger('click')
    await wrapper.find('[data-testid="walkthrough-object"]').trigger('click')
    await wrapper.find('[data-testid="shelf-rules"]').trigger('click')
    await wrapper.find('[data-testid="shelf-rules-list"] [data-testid="step-chip"]').trigger('click')
    expect(wrapper.emitted('go')).toEqual([[0], [1]])
    await wrapper.find('[data-testid="shelf-terms"]').trigger('click')
    expect(wrapper.find('[data-testid="shelf-terms-list"]').text()).toContain('Hands out short-lived sessions.')
  })

  it('marks what each step makes and enforces, and the first use of a term only', () => {
    const wrapper = spine(RICHER)
    const paragraphs = wrapper.findAll('[data-testid="walkthrough-paragraph"]')
    expect(paragraphs[0]!.find('[data-testid="paragraph-marks"]').text()).toContain('makes Binding')
    expect(paragraphs[1]!.find('[data-testid="paragraph-marks"]').text()).toContain('enforces rule 1')
    expect(wrapper.findAll('[data-testid="glossary-term"]').map((term) => term.text())).toEqual(['broker'])
  })

  it('shows an older walkthrough as before: plain rules, no shelf, no links', () => {
    const wrapper = spine(EXPLANATION)
    expect(wrapper.find('[data-testid="walkthrough-shelf"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="spine-provenance"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="spine-chapter-link"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="paragraph-marks"]').exists()).toBe(false)
  })

  it('answers the question first, then the rules, the scenario and each chapter with its steps', () => {
    const wrapper = spine(EXPLANATION)
    expect(wrapper.find('[data-testid="spine-question"]').text()).toBe('How do connections work in Rekall?')
    expect(wrapper.findAll('[data-testid="spine-answer"] p').map((paragraph) => paragraph.text())).toEqual([
      'A connection is two things kept apart.',
      'Its credential lives only in the SecretStore.'
    ])
    expect(wrapper.find('[data-testid="spine-answer"] code').text()).toBe('SecretStore')
    expect(wrapper.find('[data-testid="spine-invariants"]').text()).toContain('No database column holds a credential.')
    expect(wrapper.find('[data-testid="spine-scenario"]').text()).toContain(SCENARIO.example)
    const chapters = wrapper.findAll('[data-testid="spine-chapter"]')
    expect(chapters.map((chapter) => chapter.find('h2').text())).toEqual(['1Bind a shared connection', '2Open a broker session'])
    expect(chapters.map((chapter) => chapter.findAll('[data-testid="walkthrough-paragraph"]').length)).toEqual([1, 2])
  })

  it('marks the step being read and moves the walkthrough to a step that is clicked', async () => {
    const wrapper = spine(EXPLANATION)
    const paragraphs = wrapper.findAll('[data-testid="walkthrough-paragraph"]')
    expect(paragraphs[0]!.attributes('aria-current')).toBe('step')
    expect(paragraphs[0]!.find('[data-testid="paragraph-values"]').text()).toContain('Binding')
    expect(paragraphs[1]!.text()).toContain('broker.rs · L10–20')
    await paragraphs[1]!.trigger('click')
    expect(wrapper.emitted('go')).toEqual([[1]])
  })

  it('marks a step and its chapter whose code drifted, at the lines it moved to', () => {
    const wrapper = spine(EXPLANATION, drifted([SHIFTED], true))
    const second = wrapper.findAll('[data-testid="walkthrough-paragraph"]')[1]!
    expect(second.find('[data-testid="paragraph-drift"]').text()).toBe('Lines shifted')
    expect(second.text()).toContain('broker.rs · L30–40')
    expect(wrapper.findAll('[data-testid="spine-chapter"]')[1]!.find('.chapter-drift').exists()).toBe(true)
  })

  it('offers to reconcile a walkthrough written before it carried an answer, and lists its steps flat', async () => {
    const wrapper = spine(null)
    expect(wrapper.find('[data-testid="spine-answer"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="spine-chapter"] h2')).toHaveLength(0)
    expect(wrapper.findAll('[data-testid="walkthrough-paragraph"]')).toHaveLength(3)
    await wrapper.find('[data-testid="spine-outdated"] button').trigger('click')
    expect(wrapper.emitted('reconcile')).toHaveLength(1)
  })
})

describe('the drift bar', () => {
  function bar(props: Partial<InstanceType<typeof DiagramDriftBar>['$props']>) {
    return mount(DiagramDriftBar, { props: { drift: null, outdatedFormat: false, reconcilingOn: null, relinking: false, refusal: null, ...props } })
  }

  it('stays out of the way while the code matches', () => {
    expect(bar({ drift: { ...drifted([], false), status: 'FRESH' } }).find('[data-testid="drift-bar"]').exists()).toBe(false)
  })

  it('offers to update lines that only shifted, and shows why an update was refused', async () => {
    const wrapper = bar({ drift: drifted([SHIFTED], true), refusal: 'The cited files have uncommitted changes: commit them first.' })
    expect(wrapper.text()).toContain('1 link moved to new lines in broker.rs since c8bce30')
    await wrapper.find('[data-testid="drift-relink"]').trigger('click')
    await wrapper.find('[data-testid="drift-reconcile"]').trigger('click')
    expect(wrapper.emitted('relink')).toHaveLength(1)
    expect(wrapper.emitted('reconcile')).toHaveLength(1)
    expect(wrapper.find('[data-testid="drift-refusal"]').text()).toContain('commit them first')
  })

  it('asks for a session when the cited code itself changed', () => {
    const wrapper = bar({ drift: drifted([CHANGED], false) })
    expect(wrapper.text()).toContain('The code changed since c8bce30: 1 cited span was edited.')
    expect(wrapper.find('[data-testid="drift-relink"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="drift-reconcile"]').exists()).toBe(true)
  })

  it('follows a reconciling session instead of offering anything', async () => {
    const wrapper = bar({ drift: drifted([CHANGED], false), reconcilingOn: 'project:vega' })
    expect(wrapper.text()).toContain('A session on project:vega')
    await wrapper.find('[data-testid="drift-watch"]').trigger('click')
    expect(wrapper.emitted('watch')).toHaveLength(1)
    expect(wrapper.find('[data-testid="drift-reconcile"]').exists()).toBe(false)
  })
})

describe('the diagram card', () => {
  it('wears the drift the reader can act on, and Reconciling while a session works on it', async () => {
    const card = mount(DiagramCard, { props: { summary: summary('d1', VEGA), taskAnchor: null, arrived: false, drift: { diagramId: 'd1' as DiagramId, status: 'DRIFTED', driftedCount: 2, canRelinkLines: true } } })
    expect(card.find('[data-testid="drift-chip"]').text()).toBe('Lines shifted')
    await card.setProps({ reconciling: true })
    expect(card.find('[data-testid="drift-chip"]').text()).toBe('Reconciling')
    await card.setProps({ reconciling: false, drift: { diagramId: 'd1' as DiagramId, status: 'FRESH', driftedCount: 0, canRelinkLines: false } })
    expect(card.find('[data-testid="drift-chip"]').exists()).toBe(false)
  })
})

const drawing = shallowRef<SheetDrawing | null>(null)
vi.mock('@/features/diagram/composables/useSheetDrawing', () => ({
  useSheetDrawing: () => ({ drawing, failure: ref(null), loading: ref(false) })
}))
vi.mock('@/features/diagram/api/diagrams.api', () => ({
  fetchSourceFile: vi.fn(async (_id: string, file: string) => ({ file, language: 'rust', highlightStart: null, highlightEnd: null, totalLines: 1, lines: [{ number: 1, text: 'fn bind() {}' }], truncated: false, outOfRange: false }))
}))

describe('the walkthrough workbench', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const layout = layoutSequence(SCENE)
    drawing.value = { drawing: 'sequence', scene: SCENE, layout, calls: callTreeOf(SCENE), bounds: layout.bounds }
  })

  function workbench(drift: DiagramDrift | null = null) {
    return mount(WalkthroughWorkbench, {
      props: { diagram: walkthrough(EXPLANATION), drift, reconcilingOn: null, relinking: false, relinkRefusal: null, taskAnchor: 'task:RV-258' },
      attachTo: document.body
    })
  }

  it('lays the article, the diagram and the live code side by side, with no dialog over them', async () => {
    const wrapper = workbench()
    await flushPromises()
    expect(wrapper.find('[data-testid="walkthrough-spine"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="walkthrough-stage"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="walkthrough-code"]').exists()).toBe(true)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(wrapper.find('[data-testid="workbench-meta"]').text()).toBe('2 chapters · 3 steps')
    wrapper.unmount()
  })

  it('opens on the answer, then steps through the article, the diagram and the code together', async () => {
    const wrapper = workbench()
    await flushPromises()
    expect(wrapper.find('[data-testid="code-waiting"]').exists()).toBe(true)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    await flushPromises()

    expect(wrapper.find('[data-testid="walkthrough-paragraph"][aria-current="step"]').text()).toContain('bind(gitub)')
    expect(wrapper.find('[data-testid="stage-where"]').text()).toBe('Bind a shared connection · step 1')
    expect(wrapper.find('[data-testid="code-crumbs"]').text()).toContain('binding.rs')
    wrapper.unmount()
  })

  it('switches to the diagram canvas with D and passes the drift actions up', async () => {
    const wrapper = workbench(drifted([SHIFTED], true))
    await flushPromises()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }))
    await wrapper.find('[data-testid="drift-relink"]').trigger('click')
    expect(wrapper.emitted('canvas')).toHaveLength(1)
    expect(wrapper.emitted('relink')).toHaveLength(1)
    expect(wrapper.find('[data-testid="drift-chip"]').text()).toBe('Lines shifted')
    wrapper.unmount()
  })
})
