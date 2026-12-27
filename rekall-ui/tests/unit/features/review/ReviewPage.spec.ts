import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import ReviewPage from '@/features/review/components/ReviewPage.vue'
import { useConsoleStore } from '@/stores/console.store'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import * as changesApi from '@/features/knowledge/api/changes.api'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { CommitReference } from '@/features/commits/model/commitReference'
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

function makeTask(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id: id as TaskId, code: id.toUpperCase(), label: id, title: `Task ${id}`, status: 'IN_PROGRESS', description: null,
    projectId: 'p1' as ProjectId, projectLabel: 'vega', projectTitle: 'Vega', companyName: 'Acme', projectRepoFolder: '/work/vega', projectLivePreview: false,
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
    claimedAt, doneAt: null, position: 0, flowX: null, flowY: null, maxVisits: null, startsSession: false, principles: [], sessionProvider: null, connectionId: null,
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
  store.commitReferences = [
    { id: 'cr1', taskId: 'rk-1' as TaskId, stepId: 's1' as TaskStepId, commitHash: '9f3c1abdeadbeef', comment: 'feat: cap the wrapup', createdAt: '2026-10-01T09:02:00Z' } as CommitReference
  ]
  store.isLoading = false
  return store
}

async function mountAt(path: string) {
  await router.push(path)
  const wrapper = mount(ReviewPage, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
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

  it('gathers the claims under their task, the longest waiting first, and the count is the queue’s', async () => {
    const store = seed()
    const page = await mountAt('/review')

    const groups = page.findAll('[data-testid="review-group"]')
    expect(groups.map((group) => group.get('[data-testid="review-group-title"]').text())).toEqual(['Task rk-1', 'Task rk-2', 'Task rk-3'])
    const heading = page.get('[data-testid="review-project-heading"]')
    expect(heading.get('h2').text()).toBe('Vega')
    expect(heading.get('p').text()).toBe('Acme · 3 claims waiting')
    expect(page.findAll('[data-testid="review-item-title"]').map((row) => row.text())).toEqual(['Step s1', 'Step s2', 'Handed in whole'])
    expect(page.findAll('[data-testid="review-item-line"]').map((line) => line.text())).toEqual(['Step 1 of 1', 'Step 1 of 1'])
    expect(page.get('[data-testid="review-count"]').text()).toBe(String(store.reviewQueue.length))
  })

  it('keeps the steps of one task together even when another task claimed in between', async () => {
    const store = seed()
    store.steps = [...store.steps, { ...makeStep('s3', 'rk-1', '2026-10-01T09:20:00Z'), position: 1 }]
    const page = await mountAt('/review')

    expect(page.findAll('[data-testid="review-group"]')[0]!.findAll('[data-testid="review-item"]')).toHaveLength(2)
    expect(page.findAll('[data-testid="review-item-title"]').map((row) => row.text())).toEqual(['Step s1', 'Step s3', 'Step s2', 'Handed in whole'])
  })

  it('selects the first claim, puts its key in the URL and highlights only its row', async () => {
    seed()
    const page = await mountAt('/review')

    expect(router.currentRoute.value.params.key).toBe('s1')
    expect(page.findAll('[data-testid="review-item"]')[0]!.attributes('data-selected')).toBe('true')
    expect(page.findAll('[data-testid="review-item"][data-selected="true"]')).toHaveLength(1)
    expect(page.findAll('[data-testid="review-item-open"][aria-current="true"]')).toHaveLength(1)
    expect(page.findAll('[data-testid="review-accept-step"]')).toHaveLength(2)
  })

  it('groups matching claims by project identity and navigates the displayed order across projects', async () => {
    const store = seed()
    store.tasks = [
      makeTask('rk-1', { title: 'Export report' }),
      makeTask('rk-2', { title: 'Export report', projectId: 'p2' as ProjectId, companyName: 'Northwind' }),
      makeTask('rk-3')
    ]
    store.steps = [...store.steps, { ...makeStep('s3', 'rk-1', '2026-10-01T09:20:00Z'), position: 1 }, makeStep('s4', 'rk-3', '2026-10-01T09:30:00Z')]
    const page = await mountAt('/review/s3')

    const projects = page.findAll('[data-testid="review-project"]')
    expect(projects.map((project) => project.get('h2').text())).toEqual(['Vega', 'Vega'])
    expect(projects.map((project) => project.get('header p').text())).toEqual(['Acme · 3 claims waiting', 'Northwind · 1 claim waiting'])
    expect(projects.map((project) => project.findAll('[data-testid="review-item"]').map((row) => row.attributes('data-claim-key')))).toEqual([
      ['s1', 's3', 's4'], ['s2']
    ])

    await page.get('[data-testid="review-next"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.params.key).toBe('s4')
    press('j')
    await flushPromises()
    expect(router.currentRoute.value.params.key).toBe('s2')
    press('k')
    await flushPromises()
    expect(router.currentRoute.value.params.key).toBe('s4')

    await page.get('[data-testid="review-filter"]').setValue('northwind')
    await flushPromises()
    expect(page.findAll('[data-testid="review-project"]')).toHaveLength(1)
    expect(page.get('[data-testid="review-project-heading"]').get('p').text()).toBe('Northwind · 1 claim waiting')
    expect(page.text()).toContain('1 matching')
    expect(router.currentRoute.value.params.key).toBe('s2')
  })

  it('accepts a single step and gives the selected claim to its neighbor', async () => {
    const store = seed()
    vi.spyOn(store, 'rereadTimerStoppedByAccept').mockResolvedValue()
    const accept = vi.spyOn(store, 'decideStepClaim').mockImplementation(async (id) => {
      store.steps = store.steps.map((step) => step.id === id ? { ...step, state: 'DONE', done: true } : step)
      return '2026-10-01T10:01:00Z'
    })
    const page = await mountAt('/review/s1')

    await page.get('[data-testid="review-accept-step"]').trigger('click')
    await flushPromises()

    expect(accept).toHaveBeenCalledWith('s1', { action: 'accept', revision: '2026-10-01T07:00:00Z' })
    expect(router.currentRoute.value.fullPath).toBe('/review/s2')
    expect(page.findAll('[data-testid="review-item"]')).toHaveLength(2)
  })

  it('blocks task acceptance while another step remains and confirms eligible acceptance', async () => {
    const store = seed()
    store.steps = [...store.steps, makeStep('s3', 'rk-2', '2026-10-01T09:20:00Z', 'OPEN')]
    const accept = vi.spyOn(store, 'acceptTask').mockResolvedValue()
    const reconcile = vi.spyOn(store, 'reconcileSteps').mockResolvedValue()
    const page = await mountAt('/review/s1')
    const buttons = page.findAll('[data-testid="review-accept-task"]')

    expect((buttons[1]!.element as HTMLButtonElement).disabled).toBe(true)
    await buttons[0]!.trigger('click')
    expect(document.body.querySelector('[role="alertdialog"]')?.textContent).toContain('Every claimed step will be accepted together.')
    expect(accept).not.toHaveBeenCalled()
    document.body.querySelector<HTMLButtonElement>('[data-testid="review-accept-confirm"]')!.click()
    await flushPromises()

    expect(accept).toHaveBeenCalledWith('rk-1')
    expect(reconcile).toHaveBeenCalledOnce()
  })

  it('selects the claim a link names', async () => {
    seed()
    const page = await mountAt('/review/s2')

    expect(page.findAll('[data-testid="review-item"]')[1]!.attributes('data-selected')).toBe('true')
  })

  it('opens the plan on the claimed step when its row is pressed', async () => {
    const store = seed()
    const page = await mountAt('/review/s1')

    await page.findAll('[data-testid="review-item-open"]')[1]!.trigger('click')
    await flushPromises()

    expect(store.stepToOpen).toBe('s2')
    expect(router.currentRoute.value.name).toBe('task')
    expect(router.currentRoute.value.params).toMatchObject({ id: 'rk-2', tab: 'plan' })
  })

  it('opens the plan of a task handed in whole without choosing a step', async () => {
    const store = seed()
    const page = await mountAt('/review/rk-3')

    await page.findAll('[data-testid="review-item-open"]')[2]!.trigger('click')
    await flushPromises()

    expect(store.stepToOpen).toBeNull()
    expect(router.currentRoute.value.params).toMatchObject({ id: 'rk-3', tab: 'plan' })
  })

  it('says what was found on a claim in its row: the failed check, the commit and the deviation', async () => {
    seed()
    const page = await mountAt('/review')

    const facts = page.findAll('[data-testid="review-item"]')[0]!.findAll('[data-fact]').map((fact) => fact.attributes('data-fact'))
    expect(facts).toEqual(['checks', 'commits', 'deviation'])
    expect(page.findAll('[data-testid="review-item"]')[1]!.findAll('[data-fact]')).toHaveLength(0)
  })

  it('keeps the project’s waiting count while the filter hides some of its claims', async () => {
    seed()
    const page = await mountAt('/review')

    await page.get('[data-testid="review-filter"]').setValue('rk-2')
    await flushPromises()

    expect(page.get('[data-testid="review-project-heading"]').get('p').text()).toBe('Acme · 3 claims waiting')
  })

  it('filters by company, project or task', async () => {
    seed()
    const page = await mountAt('/review')

    await page.get('[data-testid="review-filter"]').setValue('rk-2')
    await flushPromises()
    expect(page.findAll('[data-testid="review-item"]')).toHaveLength(1)
    expect(router.currentRoute.value.params.key).toBe('s2')

    await page.get('[data-testid="review-filter"]').setValue('nothing like this')
    expect(page.get('[data-testid="review-no-results"]').text()).toContain('No reviews match your filter.')
    await page.get('[data-testid="review-clear-filter"]').trigger('click')
    expect(page.findAll('[data-testid="review-item"]')).toHaveLength(3)
  })

  it('hands the selection to the next claim once the selected one is decided elsewhere', async () => {
    const store = seed()
    await mountAt('/review/s1')

    store.steps = store.steps.map((step) => (step.id === 's1' ? { ...step, state: 'DONE', done: true } : step))
    await flushPromises()

    expect(router.currentRoute.value.params.key).toBe('s2')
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
    press('Enter')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('review-knowledge')
    expect(store.stepToOpen).toBeNull()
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

  it('says nothing waits once the queue is empty', async () => {
    const store = seed()
    store.tasks = [makeTask('rk-1')]
    store.steps = []
    const page = await mountAt('/review')

    expect(page.get('[data-testid="review-empty"]').text()).toContain('Nothing waits for you.')
    expect(router.currentRoute.value.params.key).toBeUndefined()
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

    it('opens the selected claim in its plan with Enter', async () => {
      const store = seed()
      await mountAt('/review/s2')

      press('Enter')
      await flushPromises()

      expect(store.stepToOpen).toBe('s2')
      expect(router.currentRoute.value.params).toMatchObject({ id: 'rk-2', tab: 'plan' })
    })

    it('leaves Enter to a focused control', async () => {
      const store = seed()
      await mountAt('/review/s2')
      const button = document.createElement('button')
      document.body.appendChild(button)

      press('Enter', button)
      await flushPromises()

      expect(store.stepToOpen).toBeNull()
    })

    it('ignores the keys while a field has focus', async () => {
      seed()
      await mountAt('/review/s1')
      const field = document.createElement('input')
      document.body.appendChild(field)

      press('j', field)
      await flushPromises()

      expect(router.currentRoute.value.params.key).toBe('s1')
    })
  })
})
