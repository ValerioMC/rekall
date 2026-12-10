import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { useSendBackGuardStore } from '@/features/review/store/sendBackGuard.store'
import ReviewPage from '@/features/review/components/ReviewPage.vue'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import * as changesApi from '@/features/knowledge/api/changes.api'
import type { ClaimDecision } from '@/features/review/model/claim-decision'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { CommitReference } from '@/features/commits/model/commitReference'
import type { Wrapup } from '@/features/wrapup/model/wrapup'
import type { ProjectId, TaskId, TaskStepId } from '@/model/branded'
import { installStorage } from '../../support/memoryStorage'

vi.mock('@/features/adherence/api/adherence.api', () => ({
  fetchTaskAdherence: vi.fn(async () => ({
    stepsTotal: 0, stepsDone: 0, stepsClaimed: 0, acceptedFirstTime: 0, sentBack: 0, passesTotal: 0,
    firstTimeShare: null, deviations: 0, deviationSteps: [], visits: []
  })),
  fetchProjectAdherence: vi.fn(async () => ({}))
}))

vi.mock('@/features/check/api/checks.api', () => ({
  fetchTaskCheckResults: async (taskId: string) =>
    taskId === 'rk-1'
      ? [
          { id: 'c1', checkId: 'k1', taskId, stepId: 's1', label: 'cargo test', command: 'cargo test', passed: false, timedOut: false, exitCode: 101, durationMs: 900, outputTail: 'assertion failed: left 8000, right 8003', ranAt: '2026-10-01T09:05:00Z' },
          { id: 'c2', checkId: 'k2', taskId, stepId: 's1', label: 'cargo clippy', command: 'cargo clippy', passed: true, timedOut: false, exitCode: 0, durationMs: 400, outputTail: '', ranAt: '2026-10-01T09:06:00Z' }
        ]
      : [],
  fetchChecks: async () => []
}))

vi.mock('@/features/deviations/api/deviations.api', () => ({
  fetchDeviations: async (taskId: string) =>
    taskId === 'rk-1' ? [{ id: 'd1', taskId, stepNumber: 1, stepTitle: 'Step s1', bodyMarkdown: 'Counted characters, not bytes.', createdAt: '2026-10-01T09:00:00Z', updatedAt: '2026-10-01T09:00:00Z' }] : []
}))

vi.mock('@/features/knowledge/api/changes.api')

const stub = { template: '<div />' }
const markdown = { props: ['modelValue'], template: '<div data-testid="markdown">{{ modelValue }}</div>' }

function makeTask(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id: id as TaskId, code: id.toUpperCase(), label: id, title: `Task ${id}`, status: 'IN_PROGRESS', description: null,
    projectId: 'p1' as ProjectId, projectLabel: 'vega', projectTitle: 'Vega', companyName: 'Acme', projectRepoFolder: '/work/vega',
    documentCount: 0, stepCount: 1, stepsDone: 0, draftStepCount: 0, hasWrapup: false, reviewState: 'OPEN', reviewActive: false,
    claimedAt: null, acceptedAt: null, tagId: null, tagName: null, tagIcon: null, tagColor: null, graphLaidAt: '2026-10-01T08:00:00Z',
    releaseSkipped: false, kind: 'TASK', epicId: null, quick: false, autoAccepted: false, dependsOn: [], trackerIssueKey: null,
    trackerIssueUrl: null, trackerSyncError: null, trackerContentSynced: true, pullRequestNumber: null, pullRequestUrl: null,
    pullRequestFailure: null, pullRequestMergedAt: null, anchor: `task:${id.toUpperCase()}`, updatedAt: '2026-10-01T10:00:00Z',
    ...overrides
  }
}

function makeStep(id: string, taskId: string, claimedAt: string, state: TaskStep['state'] = 'CLAIMED'): TaskStep {
  return {
    id: id as TaskStepId, taskId: taskId as TaskId, title: `Step ${id}`, guideMarkdown: null, bodyMarkdown: `Brief of ${id}`, state, done: false, runningAt: null,
    claimedAt, doneAt: null, position: 0, flowX: null, flowY: null, maxVisits: null, startsSession: false, sessionProvider: null, connectionId: null,
    passes: [], links: [], visits: [], createdAt: '2026-10-01T07:00:00Z', updatedAt: '2026-10-01T07:00:00Z'
  }
}

let pinia: Pinia
let router: Router
const mounted: VueWrapper[] = []

function seed() {
  const store = useConsoleStore()
  store.tasks = [
    makeTask('rk-1'),
    makeTask('rk-2'),
    makeTask('rk-3', { stepCount: 0, reviewActive: true, reviewState: 'CLAIMED', claimedAt: '2026-10-01T09:30:00Z' })
  ]
  store.steps = [makeStep('s2', 'rk-2', '2026-10-01T09:10:00Z'), makeStep('s1', 'rk-1', '2026-10-01T09:00:00Z')]
  store.wrapups = [{ taskId: 'rk-3' as TaskId, bodyMarkdown: 'Resume reads the stored session id.' } as Wrapup]
  store.commitReferences = [
    { id: 'cr1', taskId: 'rk-1' as TaskId, stepId: 's1' as TaskStepId, commitHash: '9f3c1abdeadbeef', comment: 'feat: cap the wrapup', createdAt: '2026-10-01T09:02:00Z' } as CommitReference
  ]
  store.isLoading = false
  store.decideStepClaim = vi.fn(async (id: TaskStepId, decision: ClaimDecision) => {
    const state = decision.action === 'accept' ? 'DONE' : decision.action === 'sendBack' ? 'OPEN' : 'CLAIMED'
    store.steps = store.steps.map((step) => step.id === id ? { ...step, state, done: state === 'DONE' } : step)
    return '2026-10-01T11:00:00Z'
  })
  store.decideTaskClaim = vi.fn(async (id, decision) => {
    const reviewState = decision.action === 'accept' ? 'DONE' : decision.action === 'sendBack' ? 'OPEN' : 'CLAIMED'
    store.tasks = store.tasks.map((task) => task.id === id ? { ...task, reviewState } : task)
    return '2026-10-01T11:00:00Z'
  })
  return store
}

async function mountAt(path: string) {
  await router.push(path)
  const wrapper = mount(ReviewPage, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: {
        AppMarkdownEditor: markdown,
        StepPassHistory: true
      }
    }
  })
  await flushPromises()
  await vi.dynamicImportSettled()
  mounted.push(wrapper)
  return wrapper
}

describe('ReviewPage', () => {
  beforeEach(() => {
    installStorage()
    pinia = createPinia()
    setActivePinia(pinia)
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/projects', name: 'projects', component: stub },
        { path: '/review/knowledge', name: 'review-knowledge', component: stub },
        { path: '/review/:key?', name: 'review', component: stub },
        { path: '/projects/:id/knowledge/changes', component: stub },
        { path: '/task/:id/:tab?/:noteId?', name: 'task', component: stub }
      ]
    })
  })

  afterEach(() => {
    mounted.splice(0).forEach((wrapper) => wrapper.unmount())
    document.body.innerHTML = ''
  })

  function press(key: string, target: EventTarget = document.body): void {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  }

  it('lists every claim, the longest waiting first, and the count is the queue’s', async () => {
    const store = seed()
    const page = await mountAt('/review')

    const titles = page.findAll('[data-testid="review-item"]').map((card) => card.text())
    expect(titles[0]).toContain('Step s1')
    expect(titles[1]).toContain('Step s2')
    expect(titles[2]).toContain('Task rk-3')
    expect(page.findAll('[data-testid="review-item-line"]')[2]!.text()).toContain('whole task')
    expect(page.get('[data-testid="review-count"]').text()).toBe(String(store.reviewQueue.length))
  })

  it('opens the first claim and puts its key in the URL, the others staying a line', async () => {
    seed()
    const page = await mountAt('/review')

    expect(router.currentRoute.value.params.key).toBe('s1')
    expect(page.findAll('[data-testid="review-claim-body"]')).toHaveLength(1)
    expect(page.findAll('[data-testid="review-item"]')[0]!.attributes('data-open')).toBe('true')
    expect(page.find('[data-testid="review-task-link"]').exists()).toBe(true)
  })

  it('opens the claim a link names', async () => {
    seed()
    const page = await mountAt('/review/s2')

    expect(page.findAll('[data-testid="review-item"]')[1]!.attributes('data-open')).toBe('true')
  })

  it('opens a claim when its title is pressed', async () => {
    seed()
    const page = await mountAt('/review/s1')

    await page.findAll('[data-testid="review-item-title"]')[1]!.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.params.key).toBe('s2')
  })

  it('says what was found on a claim before it is opened: the failed check, the commit and the deviation', async () => {
    seed()
    const page = await mountAt('/review/s2')

    const facts = page.findAll('[data-testid="review-item"]')[0]!.get('[data-testid="review-facts"]').text()
    expect(facts).toContain('1 of 2 checks failed')
    expect(facts).toContain('1 commit')
    expect(facts).toContain('Deviation')
  })

  it('shows the brief, the failed check with its output, the commit and the deviation on the open claim', async () => {
    seed()
    const page = await mountAt('/review/s1')

    const body = page.get('[data-testid="review-claim-body"]')
    expect(body.get('[data-testid="review-brief"]').text()).toBe('Brief of s1')
    expect(body.get('[data-testid="review-check-output"]').text()).toContain('left 8000, right 8003')
    expect(body.get('[data-testid="review-commits"]').text()).toContain('9f3c1ab')
    expect(body.get('[data-testid="review-commits"]').text()).toContain('feat: cap the wrapup')
    expect(body.get('[data-testid="review-deviation"]').text()).toContain('Counted characters, not bytes.')
  })

  it('shows the wrapup of a task handed in whole in place of a brief', async () => {
    seed()
    const page = await mountAt('/review/rk-3')

    expect(page.get('[data-testid="review-brief"]').text()).toBe('Resume reads the stored session id.')
    expect(page.get('[data-testid="review-accept"]').text()).toContain('Accept task')
  })

  it('shows the Claims empty state with a link to Knowledge when only knowledge changes wait', async () => {
    const store = seed()
    store.tasks = []
    store.steps = []
    vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([{ projectId: 'p1' as ProjectId, count: 4 }])
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [], settled: [] })
    await useKnowledgeChangesStore().loadCounts()
    const page = await mountAt('/review')

    expect(page.get('[data-testid="review-no-claim"]').text()).toBe('No claim waits for you.')
    expect(page.get('[data-testid="review-jump-knowledge"]').attributes('href')).toBe('/review/knowledge')
    expect(page.get('[data-testid="review-jump-knowledge"]').text()).toBe('Review 4 knowledge changes')
    expect(page.find('[data-testid="review-knowledge"]').exists()).toBe(false)
    expect(page.find('[data-testid="review-empty"]').exists()).toBe(false)
    expect(page.get('[data-testid="sub-nav-claims"]').text()).toContain('0')
    expect(page.get('[data-testid="sub-nav-knowledge"]').text()).toContain('4')
  })

  it('splits Claims and Knowledge into SubNav tabs without stacking Knowledge below claims', async () => {
    seed()
    vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([{ projectId: 'p1' as ProjectId, count: 4 }])
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [], settled: [] })
    await useKnowledgeChangesStore().loadCounts()
    const page = await mountAt('/review')

    expect(page.get('[data-testid="sub-nav-claims"]').attributes('aria-selected')).toBe('true')
    expect(page.get('[data-testid="sub-nav-claims"]').text()).toContain('3')
    expect(page.get('[data-testid="sub-nav-knowledge"]').attributes('aria-selected')).toBe('false')
    expect(page.get('[data-testid="sub-nav-knowledge"]').text()).toContain('4')
    expect(page.find('[data-testid="review-knowledge"]').exists()).toBe(false)
    expect(page.get('[data-testid="review-count"]').text()).toBe('7')
  })

  it('opens /review/knowledge without redirecting to a claim or reacting to claim shortcuts', async () => {
    const store = seed()
    vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([{ projectId: 'p1' as ProjectId, count: 4 }])
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [], settled: [] })
    await useKnowledgeChangesStore().loadCounts()
    const page = await mountAt('/review/knowledge')

    expect(router.currentRoute.value.name).toBe('review-knowledge')
    expect(router.currentRoute.value.fullPath).toBe('/review/knowledge')
    expect(page.get('[data-testid="sub-nav-knowledge"]').attributes('aria-selected')).toBe('true')
    expect(page.find('[data-testid="review-claims-pane"]').exists()).toBe(false)
    expect(page.find('[data-testid="review-next"]').exists()).toBe(false)

    press('j')
    press('k')
    press('a')
    press('s')
    press('u')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('review-knowledge')
    expect(store.decideStepClaim).not.toHaveBeenCalled()
    expect(store.decideTaskClaim).not.toHaveBeenCalled()
    expect(useSendBackGuardStore().pending).toBeNull()
  })

  it('switches from an open claim to /review/knowledge without bouncing back to the claim', async () => {
    seed()
    vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([{ projectId: 'p1' as ProjectId, count: 2 }])
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [], settled: [] })
    await useKnowledgeChangesStore().loadCounts()
    const page = await mountAt('/review/s1')

    await router.push('/review/knowledge')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('review-knowledge')
    expect(page.get('[data-testid="sub-nav-knowledge"]').attributes('aria-selected')).toBe('true')
    expect(page.find('[data-testid="review-claims-pane"]').exists()).toBe(false)
    expect(page.find('[data-testid="review-knowledge-pane"]').exists()).toBe(true)
    expect(page.find('[data-testid="review-knowledge-filter"]').exists()).toBe(true)
  })

  it('shows the Knowledge empty state with a jump back to Claims when only claims wait', async () => {
    seed()
    vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([])
    const page = await mountAt('/review/knowledge')

    expect(page.get('[data-testid="review-knowledge-empty"]').text()).toContain('No knowledge changes wait for you.')
    expect(page.get('[data-testid="review-jump-claims"]').attributes('href')).toBe('/review')
    expect(page.get('[data-testid="review-jump-claims"]').text()).toBe('Review 3 claims')
  })

  it('accepts a claim and moves on to the next', async () => {
    const store = seed()
    const page = await mountAt('/review/s1')

    await page.get('[data-testid="review-accept"]').trigger('click')
    await flushPromises()

    expect(store.decideStepClaim).toHaveBeenCalledWith('s1', expect.objectContaining({ action: 'accept' }))
    expect(router.currentRoute.value.params.key).toBe('s2')
    expect(page.findAll('[data-testid="review-item"]')).toHaveLength(2)
  })

  it('shows decision keys only for the open claim and filters by company, project or task', async () => {
    seed()
    const page = await mountAt('/review/s1')

    expect(page.findAll('[data-testid="review-accept"]')).toHaveLength(1)
    expect(page.get('[data-testid="review-item-title"]').text()).toBe('Task rk-1')
    await page.get('[data-testid="review-filter"]').setValue('Task rk-2')
    await flushPromises()
    expect(page.findAll('[data-testid="review-item"]')).toHaveLength(1)
    expect(router.currentRoute.value.params.key).toBe('s2')
    await page.get('[data-testid="review-filter"]').setValue('missing')
    expect(page.get('[data-testid="review-no-results"]').text()).toContain('No reviews match')
  })

  it('accepts a task handed in whole', async () => {
    const store = seed()
    const page = await mountAt('/review/rk-3')

    await page.get('[data-testid="review-accept"]').trigger('click')
    await flushPromises()

    expect(store.decideTaskClaim).toHaveBeenCalledWith('rk-3', expect.objectContaining({ action: 'accept' }))
  })

  it('saves send-back feedback and opens the next claim', async () => {
    const store = seed()
    const page = await mountAt('/review/s2')

    await page.get('[data-testid="review-send-back"]').trigger('click')
    await useSendBackGuardStore().confirm('Retry the export.')
    await flushPromises()

    expect(store.decideStepClaim).toHaveBeenCalledWith('s2', expect.objectContaining({
      action: 'sendBack',
      feedback: 'Retry the export.'
    }))
    expect(router.currentRoute.value.params.key).toBe('rk-3')
    expect(page.get('[data-testid="review-last-decision"]').text()).toContain('Sent back Step s2')
    await page.get('[data-testid="review-undo"]').trigger('click')
    await flushPromises()

    expect(store.decideStepClaim).toHaveBeenLastCalledWith('s2', {
      action: 'undo', outcome: 'sentBack', revision: '2026-10-01T11:00:00Z',
      claimedAt: '2026-10-01T09:10:00Z', runningAt: null
    })
    expect(router.currentRoute.value.params.key).toBe('s2')
  })

  it('can undo the last acceptance even when the queue is empty', async () => {
    const store = seed()
    store.steps = store.steps.filter((step) => step.id === 's1')
    store.tasks = store.tasks.filter((task) => task.id === 'rk-1')
    const page = await mountAt('/review/s1')

    await page.get('[data-testid="review-accept"]').trigger('click')
    await flushPromises()
    expect(page.find('[data-testid="review-empty"]').exists()).toBe(true)
    press('u')
    await flushPromises()

    expect(store.decideStepClaim).toHaveBeenLastCalledWith('s1', expect.objectContaining({ action: 'undo', outcome: 'accepted' }))
    expect(router.currentRoute.value.params.key).toBe('s1')
    expect(page.find('[data-testid="review-undo"]').exists()).toBe(false)
  })

  it('leaves nothing open after a decision when auto-advance is off', async () => {
    const store = seed()
    usePreferencesStore().reviewAutoAdvance = false
    const page = await mountAt('/review/s1')

    await page.get('[data-testid="review-accept"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.params.key).toBeUndefined()
    expect(page.findAll('[data-testid="review-claim-body"]')).toHaveLength(0)
    expect(page.findAll('[data-testid="review-item"]')).toHaveLength(2)
    await page.findAll('[data-testid="review-item-title"]')[0]!.trigger('click')
    await flushPromises()
    expect(page.findAll('[data-testid="review-claim-body"]')).toHaveLength(1)
    expect(store.decideStepClaim).toHaveBeenCalledOnce()
  })

  it('opens the feedback dialog for a claim even without the confirmation setting', async () => {
    const store = seed()
    usePreferencesStore().reviewConfirmSendBack = false
    const page = await mountAt('/review/s2')

    await page.get('[data-testid="review-send-back"]').trigger('click')
    await flushPromises()
    expect(store.decideStepClaim).not.toHaveBeenCalled()
    expect(useSendBackGuardStore().pending).not.toBeNull()

    await useSendBackGuardStore().confirm()
    expect(store.decideStepClaim).toHaveBeenCalledWith('s2', expect.objectContaining({ action: 'sendBack' }))
  })

  it('says nothing waits once the queue is empty', async () => {
    const store = seed()
    store.tasks = [makeTask('rk-1')]
    store.steps = []
    const page = await mountAt('/review')

    expect(page.get('[data-testid="review-empty"]').text()).toContain('Nothing waits for you.')
    expect(router.currentRoute.value.params.key).toBeUndefined()
  })

  it('tracks pending acceptance, announces the confirmed exit and moves focus to the next claim', async () => {
    const store = seed()
    let finishAccept: (() => void) | null = null
    store.decideStepClaim = vi.fn().mockImplementation(
      (id: string) =>
        new Promise<string>((resolve) => {
          finishAccept = () => {
            store.steps = store.steps.map((step) => (step.id === id ? { ...step, state: 'DONE', done: true } : step))
            resolve('2026-10-01T11:00:00Z')
          }
        })
    )
    const page = await mountAt('/review/s1')
    const acceptButton = page.get<HTMLButtonElement>('[data-testid="review-accept"]')
    acceptButton.element.focus()

    await acceptButton.trigger('click')
    await flushPromises()

    const firstCard = page.findAll('[data-testid="review-item"]')[0]!
    expect(firstCard.attributes('data-deciding')).toBe('accept')
    expect(acceptButton.attributes('disabled')).toBeDefined()
    expect(page.findAll('[data-testid="review-item"]')).toHaveLength(3)

    // A second press while saving does not fire a duplicate write.
    await acceptButton.trigger('click')
    expect(store.decideStepClaim).toHaveBeenCalledTimes(1)

    finishAccept!()
    await flushPromises()

    expect(router.currentRoute.value.params.key).toBe('s2')
    expect(page.get('[data-testid="review-announcement"]').text()).toBe('Accepted Step s1')
    expect(document.activeElement).toBe(page.findAll('[data-testid="review-item-title"]')[0]!.element)
  })

  it('keeps a failed acceptance in place and actionable for retry', async () => {
    const store = seed()
    store.decideStepClaim = vi
      .fn()
      .mockRejectedValueOnce(new Error('Database busy'))
      .mockImplementationOnce(async (id: string) => {
        store.steps = store.steps.map((step) => (step.id === id ? { ...step, state: 'DONE', done: true } : step))
        return '2026-10-01T11:00:00Z'
      })
    const page = await mountAt('/review/s1')

    await page.get('[data-testid="review-accept"]').trigger('click')
    await flushPromises()

    expect(page.findAll('[data-testid="review-item"]')).toHaveLength(3)
    expect(page.findAll('[data-testid="review-item"]')[0]!.attributes('data-deciding')).toBeUndefined()
    expect(page.get('[data-testid="review-accept"]').attributes('disabled')).toBeUndefined()
    expect(page.get('[data-testid="review-announcement"]').text()).toBe('')
    expect(useToastStore().toasts[0]?.message).toBe('Database busy')

    await page.get('[data-testid="review-accept"]').trigger('click')
    await flushPromises()

    expect(page.findAll('[data-testid="review-item"]')).toHaveLength(2)
    expect(router.currentRoute.value.params.key).toBe('s2')
  })

  it('keeps a failed send-back in place and actionable', async () => {
    const store = seed()
    store.decideStepClaim = vi.fn().mockRejectedValueOnce(new Error('Could not reach Rekall'))
    const page = await mountAt('/review/s1')

    await page.get('[data-testid="review-send-back"]').trigger('click')
    await flushPromises()

    await useSendBackGuardStore().confirm('Keep this feedback')
    await flushPromises()
    expect(page.findAll('[data-testid="review-item"]')).toHaveLength(3)
    expect(useSendBackGuardStore().pending).not.toBeNull()
    expect(page.get('[data-testid="review-announcement"]').text()).toBe('')
    expect(useToastStore().toasts[0]?.message).toBe('Could not reach Rekall')
  })

  it('moves focus to the next claim without opening it when auto-advance is off', async () => {
    seed()
    usePreferencesStore().reviewAutoAdvance = false
    const page = await mountAt('/review/s1')
    const acceptButton = page.get<HTMLButtonElement>('[data-testid="review-accept"]')
    acceptButton.element.focus()

    await acceptButton.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.params.key).toBeUndefined()
    expect(page.findAll('[data-testid="review-claim-body"]')).toHaveLength(0)
    expect(document.activeElement).toBe(page.findAll('[data-testid="review-item-title"]')[0]!.element)
  })

  it('clears guarded send-back state on cancel and announces after confirmed send-back', async () => {
    const store = seed()
    const page = await mountAt('/review/s2')

    await page.get('[data-testid="review-send-back"]').trigger('click')
    await flushPromises()
    useSendBackGuardStore().cancel()
    await flushPromises()

    expect(store.decideStepClaim).not.toHaveBeenCalled()
    expect(page.findAll('[data-testid="review-item"]')[1]!.attributes('data-deciding')).toBeUndefined()

    await page.get('[data-testid="review-send-back"]').trigger('click')
    await flushPromises()
    await useSendBackGuardStore().confirm()
    await flushPromises()

    expect(router.currentRoute.value.params.key).toBe('rk-3')
    expect(page.get('[data-testid="review-announcement"]').text()).toBe('Sent back Step s2')
  })

  describe('keys', () => {
    it('moves through the claims with J and K and stops at either end', async () => {
      seed()
      await mountAt('/review/s1')

      press('j')
      await flushPromises()
      expect(router.currentRoute.value.params.key).toBe('s2')
      press('j')
      press('j')
      await flushPromises()
      expect(router.currentRoute.value.params.key).toBe('rk-3')
      press('k')
      await flushPromises()
      expect(router.currentRoute.value.params.key).toBe('s2')
    })

    it('accepts the open claim with A', async () => {
      const store = seed()
      await mountAt('/review/s2')

      press('a')
      await flushPromises()

      expect(store.decideStepClaim).toHaveBeenCalledWith('s2', expect.objectContaining({ action: 'accept' }))
    })

    it('opens the send-back dialog with S', async () => {
      const store = seed()
      await mountAt('/review/s2')

      press('s')
      await flushPromises()

      expect(useSendBackGuardStore().pending).not.toBeNull()
      expect(store.decideStepClaim).not.toHaveBeenCalled()
    })

    it('ignores the keys while a field has focus', async () => {
      const store = seed()
      await mountAt('/review/s1')
      const field = document.createElement('input')
      document.body.appendChild(field)

      press('a', field)
      await flushPromises()

      expect(store.decideStepClaim).not.toHaveBeenCalled()
    })

    it('ignores the keys while the send-back question is open', async () => {
      const store = seed()
      usePreferencesStore().reviewConfirmSendBack = true
      await mountAt('/review/s1')

      press('s')
      await flushPromises()
      press('a')
      await flushPromises()

      expect(useSendBackGuardStore().pending).not.toBeNull()
      expect(store.decideStepClaim).not.toHaveBeenCalled()
    })
  })
})
