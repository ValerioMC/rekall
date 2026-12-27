import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { useConsoleStore } from '@/stores/console.store'
import ContextSizeGroup from '@/features/context/components/ContextSizeGroup.vue'
import type { ContextSize } from '@/features/context/model/context'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskId } from '@/model/branded'
import { narrowedPieces, piece, principlesPart } from './principle-pieces.fixtures'

const fetchContextSize = vi.fn<(taskId: TaskId) => Promise<ContextSize>>()
vi.mock('@/features/context/api/context.api', () => ({ fetchContextSize: (taskId: TaskId) => fetchContextSize(taskId) }))

const frames = new Map<string, () => void>()
vi.mock('@/common/stream/consoleEventStream', () => ({
  subscribeToFrame: (frame: string, listener: () => void) => {
    frames.set(frame, listener)
    return () => frames.delete(frame)
  }
}))

const measured: ContextSize = {
  characters: 43_400,
  estimatedTokens: 12_400,
  parts: [
    { label: 'Note: kmaster14.md', characters: 35_000, reference: false, pieces: [] },
    { label: 'Wrapup', characters: 7_000, reference: false, pieces: [] },
    { label: 'Note: onboarding.md', characters: 400, reference: true, pieces: [] }
  ]
}

const task = { id: 't1' as TaskId, projectId: 'p1', updatedAt: '2026-12-01T10:00:00Z' } as Task
const noteAdded: ContextSize = {
  characters: 45_850,
  estimatedTokens: 13_100,
  parts: [...measured.parts, { label: 'Note: Motion notes', characters: 2450, reference: false, pieces: [] }]
}
const descriptionChanged: ContextSize = {
  ...noteAdded,
  characters: 47_950,
  estimatedTokens: 13_700,
  parts: noteAdded.parts.map((part) => part.label === 'Wrapup' ? { ...part, characters: 9100 } : part)
}

const play = vi.fn<(element: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) => void>()
const cancel = vi.fn()
const originalAnimate = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate')

function animate(this: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions): Animation {
  play(this, frames, options)
  return { cancel } as unknown as Animation
}

function invalidateMeasurement(): void {
  const store = useConsoleStore()
  store.tasks = store.tasks.map((item) => ({
    ...item, updatedAt: new Date(Date.parse(item.updatedAt) + 1000).toISOString()
  }))
}

function outputRows(): HTMLElement[] {
  return play.mock.calls.filter(([element]) => element.hasAttribute('data-context-wash'))
    .map(([element]) => element.parentElement!)
}

async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(450)
  await flushPromises()
}

describe('the context group of the properties bar', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    fetchContextSize.mockReset().mockResolvedValue(measured)
    play.mockClear()
    cancel.mockClear()
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate })
    const store = useConsoleStore()
    store.tasks = [task]
    store.selectedTaskId = task.id
  })

  afterEach(() => {
    vi.useRealTimers()
    delete document.documentElement.dataset.motion
    if (originalAnimate) Object.defineProperty(HTMLElement.prototype, 'animate', originalAnimate)
    else Reflect.deleteProperty(HTMLElement.prototype, 'animate')
  })

  it('says it is measuring, then gives the estimate with one row per part, the heaviest first', async () => {
    const wrapper = mount(ContextSizeGroup, { props: { task } })
    expect(wrapper.get('[data-testid="context-size"]').text()).toBe('measuring…')

    await settle()

    expect(wrapper.get('[data-testid="context-size"]').text()).toBe('≈ 12.4k tokens')
    const rows = wrapper.findAll('[data-testid="context-size-parts"] li')
    expect(rows.map((row) => row.text())).toEqual([
      expect.stringContaining('Note: kmaster14.md'),
      expect.stringContaining('Wrapup'),
      expect.stringContaining('Note: onboarding.md')
    ])
    expect(rows[2]!.text()).toContain('reference')
  })

  it('suggests sending a heavy note by reference', async () => {
    const wrapper = mount(ContextSizeGroup, { props: { task } })
    await settle()

    expect(wrapper.text()).toContain('By reference')
  })

  it('says the size is unknown when the server cannot measure it', async () => {
    fetchContextSize.mockRejectedValue(new Error('down'))
    const wrapper = mount(ContextSizeGroup, { props: { task } })
    await settle()

    expect(wrapper.get('[data-testid="context-size"]').text()).toBe('size unknown')
  })

  it('cues the newly displayed note when the estimate changes in place', async () => {
    const wrapper = mount(ContextSizeGroup, { props: { task } })
    await settle()
    expect(play).not.toHaveBeenCalled()

    fetchContextSize.mockResolvedValue(noteAdded)
    invalidateMeasurement()
    await settle()

    expect(wrapper.get('[data-testid="context-size"]').text()).toBe('≈ 13.1k tokens')
    expect(outputRows().map((row) => row.textContent)).toEqual([expect.stringContaining('Note: Motion notes')])
    expect(play.mock.calls.some(([element]) => element.hasAttribute('data-context-figure'))).toBe(true)
    wrapper.unmount()
  })

  it.each([
    ['the development stylesheet', '140ms', '220ms', '320ms'],
    ['the built stylesheet', '.14s', '.22s', '.32s']
  ])('times each cue by the shared tempos as %s writes them', async (_, quick, move, slow) => {
    const wrapper = mount(ContextSizeGroup, { props: { task }, attachTo: document.body })
    await settle()
    const style = (wrapper.element as HTMLElement).style
    style.setProperty('--motion-quick', quick)
    style.setProperty('--motion-move', move)
    style.setProperty('--motion-slow', slow)

    fetchContextSize.mockResolvedValue(noteAdded)
    invalidateMeasurement()
    await settle()

    const durations = new Set(play.mock.calls.map(([, , options]) => options.duration))
    expect([...durations].sort()).toEqual([140, 220, 320])
    wrapper.unmount()
  })

  it('cues only the changed contributor on a same-task edit and ignores an unchanged refresh', async () => {
    fetchContextSize.mockResolvedValueOnce(noteAdded)
    const wrapper = mount(ContextSizeGroup, { props: { task } })
    await settle()

    fetchContextSize.mockResolvedValue(descriptionChanged)
    invalidateMeasurement()
    await settle()
    expect(wrapper.get('[data-testid="context-size"]').text()).toBe('≈ 13.7k tokens')
    expect(outputRows().map((row) => row.textContent)).toEqual([expect.stringContaining('Wrapup')])
    expect(play.mock.calls.some(([element]) => element.hasAttribute('data-context-value'))).toBe(true)

    play.mockClear()
    fetchContextSize.mockResolvedValue(structuredClone(descriptionChanged))
    invalidateMeasurement()
    await settle()
    expect(play).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('keeps the newest measurement when successive requests resolve out of order', async () => {
    const wrapper = mount(ContextSizeGroup, { props: { task } })
    await settle()
    let respond: (value: ContextSize) => void = () => undefined
    fetchContextSize.mockImplementationOnce(() => new Promise((resolve) => { respond = resolve }))
    invalidateMeasurement()
    await settle()

    fetchContextSize.mockResolvedValue(descriptionChanged)
    invalidateMeasurement()
    await settle()
    respond(noteAdded)
    await flushPromises()

    expect(wrapper.get('[data-testid="context-size"]').text()).toBe('≈ 13.7k tokens')
    wrapper.unmount()
  })

  it('cancels moving elements when a newer measurement arrives before they finish', async () => {
    const wrapper = mount(ContextSizeGroup, { props: { task } })
    await settle()
    fetchContextSize.mockResolvedValue(noteAdded)
    invalidateMeasurement()
    await settle()

    fetchContextSize.mockResolvedValue(descriptionChanged)
    invalidateMeasurement()
    await settle()

    expect(cancel).toHaveBeenCalled()
    expect(wrapper.get('[data-testid="context-size"]').text()).toBe('≈ 13.7k tokens')
    wrapper.unmount()
  })

  it('treats a different task and the first result after a failure as quiet baselines', async () => {
    const wrapper = mount(ContextSizeGroup, { props: { task } })
    await settle()
    fetchContextSize.mockResolvedValue(noteAdded)
    await wrapper.setProps({ task: { ...task, id: 't2' as TaskId } })
    await settle()
    expect(wrapper.get('[data-testid="context-size"]').text()).toBe('≈ 13.1k tokens')
    expect(play).not.toHaveBeenCalled()

    fetchContextSize.mockRejectedValue(new Error('down'))
    invalidateMeasurement()
    await settle()
    expect(wrapper.get('[data-testid="context-size"]').text()).toBe('size unknown')
    fetchContextSize.mockResolvedValue(descriptionChanged)
    invalidateMeasurement()
    await settle()
    expect(wrapper.get('[data-testid="context-size"]').text()).toBe('≈ 13.7k tokens')
    expect(play).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('renders the new estimate, bars and rows immediately in Reduced motion', async () => {
    const wrapper = mount(ContextSizeGroup, { props: { task } })
    await settle()

    document.documentElement.dataset.motion = 'reduced'
    fetchContextSize.mockResolvedValue(noteAdded)
    invalidateMeasurement()
    await settle()

    expect(wrapper.get('[data-testid="context-size"]').text()).toBe('≈ 13.1k tokens')
    expect(wrapper.get('[data-testid="context-size-parts"]').text()).toContain('Note: Motion notes')
    expect(wrapper.findAll('[data-context-fill]')).toHaveLength(4)
    expect(play).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

const narrowed: ContextSize = {
  characters: 26_600,
  estimatedTokens: 7600,
  parts: [principlesPart(narrowedPieces, 19_600), { label: 'Wrapup', characters: 7000, reference: false, pieces: [] }]
}

async function mountNarrowed() {
  fetchContextSize.mockResolvedValue(narrowed)
  const wrapper = mount(ContextSizeGroup, { props: { task } })
  await settle()
  return wrapper
}

describe('the Principles row of the context group', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    fetchContextSize.mockReset()
    const store = useConsoleStore()
    store.tasks = [task]
    store.selectedTaskId = task.id
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('draws one piece by language and one hollow piece for what does not load, each spoken whole', async () => {
    const wrapper = await mountNarrowed()

    const pieces = wrapper.findAll('[data-testid="principle-piece"]')
    expect(pieces.map((shown) => shown.attributes('aria-label'))).toEqual([
      'General, 1k tokens, always loads',
      'Rust, 2.5k tokens, with Axum · named by step 3 +2',
      'Project’s own, 2k tokens, always loads',
      '2 sets not loaded, 1.5k tokens, Tauri, TypeScript'
    ])
    wrapper.unmount()
  })

  it('has no hollow piece when everything loads', async () => {
    fetchContextSize.mockResolvedValue({ ...narrowed, parts: [principlesPart([piece()], 3500)] })
    const wrapper = mount(ContextSizeGroup, { props: { task } })
    await settle()

    expect(wrapper.findAll('[data-testid="principle-piece"]').map((shown) => shown.attributes('aria-label'))).toEqual([
      'General, 1k tokens, always loads'
    ])
    wrapper.unmount()
  })

  it.each([
    ['pointerenter', 'pointerleave'],
    ['focus', 'blur']
  ])('shows a piece on %s and the totals again on %s', async (enter, leave) => {
    const wrapper = await mountNarrowed()
    const shown = () => wrapper.findAll('[data-testid="principle-readout"]').filter((readout) => readout.attributes('data-shown') === 'true')
    expect(shown().map((readout) => readout.text())).toEqual(['5.6k of 7.1k tokens load4 of 6 sets'])

    const rust = wrapper.findAll('[data-testid="principle-piece"]')[1]!
    await rust.trigger(enter)
    expect(shown().map((readout) => readout.text())).toEqual(['Rust2.5k tokenswith Axum · named by step 3 +2'])

    await rust.trigger(leave)
    expect(shown().map((readout) => readout.text())).toEqual(['5.6k of 7.1k tokens load4 of 6 sets'])
    wrapper.unmount()
  })

  it('opens a list of every set, closed at first', async () => {
    const wrapper = await mountNarrowed()
    const list = wrapper.get('[data-testid="principle-sets"]')

    expect(list.attributes('open')).toBeUndefined()
    expect(list.get('summary').text()).toBe('All 6 sets')
    expect(list.get('ul').attributes('tabindex')).toBe('0')
    const rows = list.findAll('[data-testid="principle-set"]')
    expect(rows).toHaveLength(6)
    expect(rows[2]!.text()).toContain('step 3')
    expect(rows[2]!.attributes('title')).toBe('Serve the route')
    expect(rows[3]!.text()).toContain('not named, does not load')
    wrapper.unmount()
  })

  it('keeps its own row when lighter than everything that is folded into Others', async () => {
    const parts = [1, 2, 3, 4, 5].map((index) => ({ label: `Part ${index}`, characters: 9000 * index, reference: false, pieces: [] }))
    fetchContextSize.mockResolvedValue({ ...narrowed, parts: [...parts, principlesPart([piece()], 100)] })
    const wrapper = mount(ContextSizeGroup, { props: { task } })
    await settle()

    const rows = wrapper.findAll('[data-testid="context-size-parts"] > li').map((row) => row.text())
    expect(rows).toHaveLength(5)
    expect(rows.some((row) => row.startsWith('Principles'))).toBe(true)
    wrapper.unmount()
  })

  it('measures again when a step names another set', async () => {
    const store = useConsoleStore()
    const step = { id: 's1', taskId: task.id, updatedAt: '2026-12-01T10:00:00Z', state: 'OPEN', principles: [] } as unknown as TaskStep
    store.steps = [step]
    const wrapper = await mountNarrowed()
    fetchContextSize.mockClear()

    store.steps = [{ ...step, principles: ['Rust'] }]
    await settle()

    expect(fetchContextSize).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('measures again when a set is loaded on a task with no steps, and stops listening once gone', async () => {
    const wrapper = await mountNarrowed()
    fetchContextSize.mockClear()

    frames.get('task-created')!()
    await settle()

    expect(fetchContextSize).toHaveBeenCalledOnce()
    wrapper.unmount()
    expect(frames.has('task-created')).toBe(false)
  })
})
