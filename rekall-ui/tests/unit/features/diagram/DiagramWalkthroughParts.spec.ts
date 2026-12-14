import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from 'vue'
import ExplainCodeDialog from '@/features/diagram/components/dialogs/ExplainCodeDialog.vue'
import DiagramTitleCard from '@/features/diagram/components/viewer/DiagramTitleCard.vue'
import ViewModeSwitch from '@/features/diagram/components/viewer/ViewModeSwitch.vue'
import WalkthroughTransport from '@/features/diagram/components/walkthrough/WalkthroughTransport.vue'
import { BEAT_MILLISECONDS, useWalkthrough } from '@/features/diagram/composables/useWalkthrough'
import { callTreeOf } from '@/features/diagram/lib/call-tree'
import { layoutSequence } from '@/features/diagram/lib/layout/sequence-layout'
import { ORION, REPORT, SCENARIO, VEGA, project, summary, task } from './diagram.fixtures'
import type { SheetDrawing } from '@/features/diagram/lib/sheet-drawing'
import type { SequenceScene } from '@/features/diagram/lib/scene/sequence-scene'
import type { DiagramScenario, DiagramSheet, Walkthrough, WalkthroughChapter } from '@/features/diagram/model/diagram'
import type { GenerationRequest } from '@/features/diagram/store/diagram.store'
import type { CompanyId } from '@/model/branded'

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
    { type: 'message', number: 4, from: 'S', to: 'C', text: 'Order', line: 'dashed', head: 'arrow' }
  ]
}

const WORDS: Walkthrough = {
  external: ['DB'],
  loops: {},
  messages: {
    '#1': { explain: 'The service owns the transaction.', input: '{ sku: "A-7" }', output: 'Order', opens: 1, raisedAt: null },
    '#2': { explain: null, input: 'Order', output: 'id', opens: null, raisedAt: null }
  }
}

function sheet(walkthrough: Walkthrough | null, title: string | null = null): DiagramSheet {
  return { kind: 'sequence', title, mermaid: 'sequenceDiagram', links: {}, walkthrough }
}

function drawn(scene: SequenceScene): SheetDrawing {
  const layout = layoutSequence(scene)
  return { drawing: 'sequence', scene, layout, calls: callTreeOf(scene), bounds: layout.bounds }
}

describe('the walkthrough transport', () => {
  it('counts the steps, and goes back and forth or plays', async () => {
    const wrapper = mount(WalkthroughTransport, { props: { position: 1, count: 4, playing: false, onScenario: false, trail: ['Place an order'] } })
    expect(wrapper.find('[data-testid="walkthrough-counter"]').text()).toBe('Step 2 of 4')
    await wrapper.find('[data-testid="walkthrough-next"]').trigger('click')
    await wrapper.find('[data-testid="walkthrough-previous"]').trigger('click')
    await wrapper.find('[data-testid="walkthrough-toggle"]').trigger('click')
    expect(Object.keys(wrapper.emitted())).toEqual(expect.arrayContaining(['next', 'previous', 'toggle']))
    expect(wrapper.find('[data-testid="walkthrough-trail"]').exists()).toBe(false)
  })

  it('counts the scenario as no step yet', () => {
    const wrapper = mount(WalkthroughTransport, { props: { position: -1, count: 4, playing: false, onScenario: true, trail: ['Place an order'] } })
    expect(wrapper.find('[data-testid="walkthrough-counter"]').text()).toContain('4 steps')
  })

  it('shows the calls stepped into and backs out to one of them', async () => {
    const wrapper = mount(WalkthroughTransport, { props: { position: 0, count: 1, playing: false, onScenario: false, trail: ['Place an order', 'place(order)'] } })
    await wrapper.find('[data-testid="walkthrough-trail"]').trigger('click')
    expect(wrapper.emitted('backTo')).toEqual([[0]])
  })
})

describe('the view switch', () => {
  it('offers the walkthrough only on a sequence', async () => {
    const wrapper = mount(ViewModeSwitch, { props: { mode: 'diagram' as const, playable: false } })
    expect(wrapper.find('[data-testid="view-mode-walkthrough"]').attributes('disabled')).toBeDefined()
    await wrapper.setProps({ playable: true })
    await wrapper.find('[data-testid="view-mode-walkthrough"]').trigger('click')
    expect(wrapper.emitted('change')).toEqual([['walkthrough']])
  })
})

describe('useWalkthrough', () => {
  let scope: EffectScope

  beforeEach(() => { scope = effectScope() })
  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
  })

  const INNER: SequenceScene = { ...SCENE, steps: [{ type: 'message', number: 1, from: 'S', to: 'S', text: 'validate', line: 'solid', head: 'arrow' }] }

  const CHAPTERS: readonly WalkthroughChapter[] = [
    { title: 'Take the order', summary: 'The controller hands it on.', sheet: 0, fromMessage: 1, toMessage: 1, kind: 'story', variants: [], differences: [] },
    { title: 'Store it', summary: 'One insert.', sheet: 0, fromMessage: 2, toMessage: 4, kind: 'story', variants: [], differences: [] }
  ]

  function player(scenario: DiagramScenario | null = null, chapters: readonly WalkthroughChapter[] = []) {
    const sheets = ref<readonly DiagramSheet[]>([sheet(WORDS, 'Place an order'), sheet(null, 'Inside place')])
    const sheetIndex = ref(0)
    const drawing = shallowRef<SheetDrawing | null>(drawn(SCENE))
    const walk = scope.run(() => useWalkthrough(sheets, sheetIndex, drawing, ref(scenario), ref(chapters)))!
    return { sheetIndex, drawing, walk }
  }

  it('plays the calls and passes the replies that only carry a value', () => {
    const { walk } = player()
    expect(walk.beats.value.map((beat) => beat.message.text)).toEqual(['place(order)', 'insert(order)'])
  })

  it('groups the steps under the chapters and jumps from one chapter to the next', () => {
    const { walk } = player(SCENARIO, CHAPTERS)
    expect(walk.chapters.value.map((chapter) => chapter.title)).toEqual(['Take the order', 'Store it'])
    expect(walk.chapter.value).toBe(-1)
    walk.jumpChapter(1)
    expect(walk.chapter.value).toBe(0)
    walk.keyAction(']')?.()
    expect(walk.chapter.value).toBe(1)
    expect(walk.beat.value?.message.text).toBe('insert(order)')
    walk.keyAction('[')?.()
    expect(walk.position.value).toBe(0)
  })

  it('answers the reading keys and leaves the others alone', () => {
    const { walk } = player()
    walk.keyAction('ArrowRight')?.()
    expect(walk.position.value).toBe(1)
    walk.keyAction('Home')?.()
    expect(walk.position.value).toBe(0)
    walk.keyAction('End')?.()
    expect(walk.position.value).toBe(1)
    expect(walk.keyAction('q')).toBeNull()
  })

  it('opens on the scenario, and Next goes to message 1', () => {
    const { walk } = player(SCENARIO)
    expect(walk.onScenario.value).toBe(true)
    expect(walk.beat.value).toBeNull()
    walk.next()
    expect(walk.onScenario.value).toBe(false)
    expect(walk.beat.value?.message.text).toBe('place(order)')
    walk.previous()
    expect(walk.onScenario.value).toBe(true)
  })

  it('starts at message 1 on a diagram without a scenario', () => {
    const { walk } = player()
    expect(walk.onScenario.value).toBe(false)
    expect(walk.beat.value?.message.text).toBe('place(order)')
  })

  it('does not show the scenario again inside a call stepped into', async () => {
    const { drawing, walk } = player(SCENARIO)
    walk.next()
    walk.stepInto()
    drawing.value = drawn(INNER)
    await nextTick()
    walk.previous()
    expect(walk.onScenario.value).toBe(false)
    expect(walk.stack.value).toEqual([{ sheetIndex: 0, position: 0, via: null }])
  })

  it('steps into a call by opening its sheet, and back out onto the caller', async () => {
    const { sheetIndex, drawing, walk } = player()
    walk.stepInto()
    expect(sheetIndex.value).toBe(1)
    drawing.value = drawn(INNER)
    await nextTick()
    expect(walk.beat.value?.message.text).toBe('validate')

    walk.next()
    expect(sheetIndex.value).toBe(0)
    expect(walk.position.value).toBe(1)
  })

  it('plays one beat at a time and stops at the end', async () => {
    vi.useFakeTimers()
    const { walk } = player()
    walk.toggle()
    await nextTick()
    vi.advanceTimersByTime(BEAT_MILLISECONDS)
    await nextTick()
    expect(walk.position.value).toBe(1)
    vi.advanceTimersByTime(BEAT_MILLISECONDS)
    await nextTick()
    expect(walk.playing.value).toBe(false)
    walk.toggle()
    expect(walk.position.value).toBe(0)
  })

  it('starts again on a sheet picked by hand', async () => {
    const { sheetIndex, walk } = player()
    walk.goTo(2)
    sheetIndex.value = 1
    await nextTick()
    expect(walk.stack.value).toEqual([{ sheetIndex: 1, position: 0, via: null }])
  })
})

describe('the explain dialog', () => {
  it('picks a company, then one of its projects, and asks for a walkthrough of what was described', async () => {
    const other = { ...project(ORION, 'orion'), companyId: 'c-beta' as CompanyId, companyName: 'beta' }
    const wrapper = mount(ExplainCodeDialog, {
      props: { projects: [project(VEGA, 'vega'), other], tasks: [task(REPORT, 'report-builder', VEGA)], initialProjectId: VEGA, initialTaskId: null, sending: false },
      attachTo: document.body
    })
    expect(document.querySelector('[data-testid="explain-submit"]')?.hasAttribute('disabled')).toBe(true)

    await wrapper.find('[data-testid="explain-request"]').setValue('How an order is placed')

    expect(document.querySelector('[data-testid="explain-preview"]')?.textContent).toContain('/rk project:vega explain "How an order is placed"')
    await wrapper.find('[data-testid="explain-submit"]').trigger('click')
    const [[asked]] = wrapper.emitted('explain') as [[GenerationRequest]]
    expect(asked).toEqual({ projectId: VEGA, taskId: null, request: 'How an order is placed', kinds: ['sequence'], walkthrough: true })
    wrapper.unmount()
  })
})

describe('the scenario', () => {
  it('sits above the picture in the title card, and is absent when there is none', () => {
    const titleCard = (scenario: DiagramScenario | null) =>
      mount(DiagramTitleCard, {
        props: { diagram: { ...summary('d1', VEGA), scenario, explanation: null, sheets: [] }, scenario, siblings: [], projectAnchor: null, taskAnchor: null }
      })
    expect(titleCard(SCENARIO).find('[data-testid="diagram-scenario"]').text()).toContain(SCENARIO.example)
    expect(titleCard(null).find('[data-testid="diagram-scenario"]').exists()).toBe(false)
  })
})
