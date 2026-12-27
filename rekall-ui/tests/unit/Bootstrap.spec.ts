import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import Bootstrap from '@/Bootstrap.vue'
import { router } from '@/router'
import { fetchWrapups } from '@/features/wrapup/api/wrapups.api'
import { fetchSteps } from '@/features/steps/api/steps.api'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskId, TaskStepId } from '@/model/branded'
import { FakeEventSource, chatSession } from './features/chat/support'
import { taskFixture } from './support/taskFixture'

/**
 * The boot-time branch: which of the three top-level screens mounts. The screens themselves are
 * stubbed, because what is under test here is the branching, not their contents — those have
 * their own specs. The routed screens (the console among them) render through `router-view` now,
 * so the ready case needs the router installed and the catalog fetches stubbed, the same way
 * `store.load()` is stubbed everywhere else it runs in a test.
 */
const fetchDatabaseStatus = vi.fn()

vi.mock('@/features/settings/api/settings.api', () => ({ fetchDatabaseStatus: () => fetchDatabaseStatus() }))

vi.mock('@/features/catalog/api/catalog.api', () => ({
  fetchCompanies: vi.fn(async () => []),
  fetchProjects: vi.fn(async () => []),
  fetchTasks: vi.fn(async () => []),
  fetchTags: vi.fn(async () => [])
}))
vi.mock('@/features/notes/api/documents.api', () => ({ fetchAllDocuments: vi.fn(async () => []) }))
vi.mock('@/features/claude/api/terminal.api', () => ({ fetchTerminals: vi.fn(async () => []) }))
vi.mock('@/features/wrapup/api/wrapups.api', () => ({ fetchWrapups: vi.fn(async () => []) }))
vi.mock('@/features/steps/api/steps.api', () => ({ fetchSteps: vi.fn(async () => []) }))
vi.mock('@/features/workingset/api/working-set.api', () => ({ fetchWorkingSet: vi.fn(async () => ({ tasks: [], places: [] })) }))
vi.mock('@/features/time/api/time-entries.api', () => ({ fetchTimeEntries: vi.fn(async () => []) }))
vi.mock('@/features/skills/api/skill-assignments.api', () => ({
  fetchSkillAssignments: vi.fn(async () => ({ taskSkills: [], tagSkills: [] })),
  setTaskSkills: vi.fn(),
  setStepSkills: vi.fn(),
  setTagSkills: vi.fn()
}))

vi.mock('@/features/commits/api/commitReference.api', () => ({
  fetchCommitReferences: vi.fn(async () => [])
}))

vi.mock('@/App.vue', () => ({
  default: { name: 'AppStub', template: '<div data-testid="app-stub" />' }
}))
vi.mock('@/features/settings/components/FirstRunSetup.vue', () => ({
  default: { name: 'FirstRunSetupStub', template: '<div data-testid="first-run-stub" />' }
}))
vi.mock('@/features/settings/components/DatabaseUnreachable.vue', () => ({
  default: {
    name: 'DatabaseUnreachableStub',
    props: ['status'],
    template: '<div data-testid="unreachable-stub" />'
  }
}))

const frameHub = vi.hoisted(() => {
  const listeners = new Map<string, Set<(event: Event) => void>>()
  return {
    listeners,
    open: false,
    emit(frameName: string, data: string | undefined): void {
      for (const listener of [...(listeners.get(frameName) ?? [])]) listener(Object.assign(new Event(frameName), { data }))
    },
    count: (frameName: string): number => listeners.get(frameName)?.size ?? 0
  }
})

vi.mock('@/common/stream/consoleEventStream', () => ({
  isConsoleStreamOpen: () => frameHub.open,
  subscribeToFrame: (frameName: string, listener: (event: Event) => void) => {
    const bucket = frameHub.listeners.get(frameName) ?? new Set()
    bucket.add(listener)
    frameHub.listeners.set(frameName, bucket)
    return () => bucket.delete(listener)
  }
}))

function checklistStep(id: string, state: TaskStep['state']): TaskStep {
  return {
    id: id as TaskStepId,
    taskId: 't-1' as TaskId,
    title: id,
    guideMarkdown: null,
    bodyMarkdown: null,
    state,
    done: state === 'DONE',
    runningAt: null,
    claimedAt: null,
    doneAt: null,
    position: 0,
    flowX: null,
    flowY: null,
    maxVisits: null,
    startsSession: false, principles: [],
    sessionProvider: null,
    connectionId: null,
    passes: [],
    links: [],
    visits: [],
    createdAt: '2026-09-07T09:00:00Z',
    updatedAt: '2026-09-07T09:00:00Z'
  }
}

/**
 * Unmounted after every test, and not only for tidiness: this component listens on `window`,
 * so one left mounted would answer the next test's events alongside the one under it.
 */
const mounted: ReturnType<typeof mount>[] = []

async function mountBootstrap({ transition = true } = {}) {
  setActivePinia(createPinia())
  await router.push('/console')
  const wrapper = mount(Bootstrap, {
    global: { plugins: [router], stubs: { transition } },
    attachTo: document.body
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.unstubAllGlobals()
})

describe('Bootstrap', () => {
  it('mounts the console when the database is ready', async () => {
    fetchDatabaseStatus.mockResolvedValue({ status: 'READY', active: null, databases: [] })

    const wrapper = await mountBootstrap()
    await flushPromises()

    expect(wrapper.find('[data-testid="app-stub"]').exists()).toBe(true)
  })

  it('renders the destination before an animation frame and keeps the navigation chrome mounted', async () => {
    fetchDatabaseStatus.mockResolvedValue({ status: 'READY', active: null, databases: [] })
    const wrapper = await mountBootstrap({ transition: false })
    const menu = wrapper.get('[data-testid="nav-menu-trigger"]').element
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1))

    await router.push('/projects')

    expect(wrapper.find('[data-testid="app-stub"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="new-project"]').isVisible()).toBe(true)
    expect(wrapper.get('[data-testid="nav-menu-trigger"]').element).toBe(menu)

    await router.push('/console')

    expect(wrapper.find('[data-testid="new-project"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="app-stub"]').isVisible()).toBe(true)
    expect(wrapper.get('[data-testid="nav-menu-trigger"]').element).toBe(menu)
  })

  it('draws the toasts itself, so every screen shows them', async () => {
    fetchDatabaseStatus.mockResolvedValue({ status: 'READY', active: null, databases: [] })
    const wrapper = await mountBootstrap()

    useToastStore().notify('1 unused image found')
    await flushPromises()

    expect(wrapper.get('[data-testid="toast"]').text()).toContain('1 unused image found')
  })

  /**
   * The loop ends outside this window: a session writes the wrapup through MCP, and what was on
   * screen when it did knows nothing about it. Coming back to the window is when the answer is
   * wanted, and reloading the page to get it is not an answer.
   */
  it('reads everything again when the window comes back to the front', async () => {
    fetchDatabaseStatus.mockResolvedValue({ status: 'READY', active: null, databases: [] })
    await mountBootstrap()
    vi.mocked(fetchWrapups).mockClear()

    window.dispatchEvent(new Event('focus'))
    await flushPromises()

    expect(fetchWrapups).toHaveBeenCalledOnce()
  })

  /** A pane holds the draft being typed. Replacing the record underneath it loses a paragraph. */
  it('leaves the screen alone while something on it is waiting to be saved', async () => {
    fetchDatabaseStatus.mockResolvedValue({ status: 'READY', active: null, databases: [] })
    await mountBootstrap()
    useConsoleStore().saveState = 'unsaved'
    vi.mocked(fetchWrapups).mockClear()

    window.dispatchEvent(new Event('focus'))
    await flushPromises()

    expect(fetchWrapups).not.toHaveBeenCalled()
  })

  it('mounts the first-run wizard when nothing is configured yet', async () => {
    fetchDatabaseStatus.mockResolvedValue({ status: 'SETUP_NEEDED', active: null, databases: [] })

    const wrapper = await mountBootstrap()

    expect(wrapper.find('[data-testid="first-run-stub"]').exists()).toBe(true)
  })

  it('mounts the recovery screen when the configured database cannot be reached', async () => {
    fetchDatabaseStatus.mockResolvedValue({
      status: 'UNREACHABLE',
      active: { id: '1', label: 'Local', path: '/a', active: true, reachable: false, addedAt: 't', lastUsedAt: 't' },
      databases: []
    })

    const wrapper = await mountBootstrap()

    expect(wrapper.find('[data-testid="unreachable-stub"]').exists()).toBe(true)
  })

  it('shows a plain message if the status call itself cannot be reached', async () => {
    fetchDatabaseStatus.mockRejectedValue(new Error('network error'))

    const wrapper = await mountBootstrap()

    expect(wrapper.text()).toContain("couldn't be reached")
  })

  it('follows the selected task\'s chat from any screen', async () => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
    fetchDatabaseStatus.mockResolvedValue({ status: 'READY', active: null, databases: [] })
    await mountBootstrap()

    useTerminalStore().upsert(chatSession())
    useConsoleStore().selectedTaskId = 't-1' as TaskId
    await flushPromises()

    expect(FakeEventSource.instances.map((source) => source.url)).toContain('/api/chat/chat-1/events?after=0')
  })

  /**
   * A feed that missed frames leaves the checklist stale until a reload. The server says so on
   * connect and on a gap, and the console rereads the saved checklist with the window in focus.
   */
  describe('checklist recovery', () => {
    async function mountWithStream(streamOpen = false) {
      frameHub.listeners.clear()
      frameHub.open = streamOpen
      fetchDatabaseStatus.mockResolvedValue({ status: 'READY', active: null, databases: [] })
      vi.mocked(fetchSteps).mockClear()
      await mountBootstrap()
    }

    it('catches up once on installation when the feed was ready during the first load', async () => {
      vi.mocked(fetchSteps).mockResolvedValue([checklistStep('a', 'CLAIMED')])

      await mountWithStream(true)

      expect(vi.mocked(fetchSteps)).toHaveBeenCalledTimes(2)
      expect(useConsoleStore().steps.map((step) => step.state)).toEqual(['CLAIMED'])
      vi.mocked(fetchSteps).mockResolvedValue([])
    })

    it('rereads the saved checklist when the server says the feed is ready', async () => {
      await mountWithStream()
      useConsoleStore().tasks = [taskFixture('t-1' as TaskId)]
      vi.mocked(fetchSteps).mockClear()
      vi.mocked(fetchSteps).mockResolvedValueOnce([checklistStep('a', 'CLAIMED'), checklistStep('b', 'CLAIMED')])

      frameHub.emit('open', 'ready')
      await flushPromises()

      expect(useConsoleStore().steps.map((step) => step.state)).toEqual(['CLAIMED', 'CLAIMED'])
      expect(useConsoleStore().reviewQueue).toHaveLength(2)
    })

    it('ignores the browser open event, which is not the server frame', async () => {
      await mountWithStream()
      vi.mocked(fetchSteps).mockClear()

      frameHub.emit('open', undefined)
      await flushPromises()

      expect(fetchSteps).not.toHaveBeenCalled()
    })

    it('rereads on a resync and drops a step the saved checklist no longer has', async () => {
      await mountWithStream()
      useConsoleStore().steps = [checklistStep('a', 'OPEN'), checklistStep('b', 'OPEN')]
      vi.mocked(fetchSteps).mockResolvedValueOnce([checklistStep('a', 'OPEN')])

      frameHub.emit('resync', 'steps')
      await flushPromises()

      expect(useConsoleStore().steps.map((step) => step.id)).toEqual(['a'])
    })

    it('keeps the current checklist when the read fails and recovers on the next signal', async () => {
      await mountWithStream()
      useConsoleStore().steps = [checklistStep('a', 'OPEN')]
      vi.mocked(fetchSteps).mockRejectedValueOnce(new Error('offline'))

      frameHub.emit('resync', 'steps')
      await flushPromises()
      expect(useConsoleStore().steps.map((step) => step.state)).toEqual(['OPEN'])
      expect(useToastStore().toasts).toHaveLength(1)

      vi.mocked(fetchSteps).mockResolvedValueOnce([checklistStep('a', 'CLAIMED')])
      frameHub.emit('resync', 'steps')
      await flushPromises()
      expect(useConsoleStore().steps.map((step) => step.state)).toEqual(['CLAIMED'])
    })

    it('keeps one listener across route changes', async () => {
      await mountWithStream()
      await router.push('/projects')
      await router.push('/console')
      vi.mocked(fetchSteps).mockClear()

      frameHub.emit('resync', 'steps')
      await flushPromises()

      expect(frameHub.count('resync')).toBe(1)
      expect(fetchSteps).toHaveBeenCalledTimes(1)
    })
  })
})
