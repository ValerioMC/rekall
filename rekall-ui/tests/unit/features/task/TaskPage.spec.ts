import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import TaskPage from '@/features/task/components/TaskPage.vue'
import { useTaskEditor } from '@/features/catalog/composables/useTaskEditor'
import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import type { Terminal } from '@/features/claude/model/terminal'
import { useConsoleStore } from '@/stores/console.store'
import { useClaudeResourcesStore } from '@/features/claude-resources/store/claudeResources.store'
import { useToastStore } from '@/stores/toast.store'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { ProjectId, TaskId, TaskStepId, TerminalId } from '@/model/branded'

vi.mock('@/features/adherence/api/adherence.api', () => ({
  fetchTaskAdherence: vi.fn(async () => ({
    stepsTotal: 0, stepsDone: 0, stepsClaimed: 0, acceptedFirstTime: 0, sentBack: 0, passesTotal: 0,
    firstTimeShare: null, deviations: 0, deviationSteps: [], visits: []
  })),
  fetchProjectAdherence: vi.fn(async () => ({
    stepsTotal: 0, stepsDone: 0, stepsClaimed: 0, acceptedFirstTime: 0, sentBack: 0, passesTotal: 0,
    firstTimeShare: null, deviations: 0, mostSentBack: []
  }))
}))

vi.mock('@/features/context/api/context.api', () => ({ fetchContextSize: vi.fn(() => new Promise(() => undefined)) }))
vi.mock('@/features/worktree/api/taskBranch.api', () => ({ fetchTaskBranch: vi.fn(async () => null) }))
vi.mock('@/features/dependency/api/dependencies.api')

const stub = { template: '<div />' }

function makeTask(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id: id as TaskId,
    code: id.toUpperCase(), label: id,
    title: `Task ${id}`,
    status: 'IN_PROGRESS',
    description: null,
    projectId: 'p1' as ProjectId,
    projectLabel: 'vega',
    projectTitle: 'Vega',
    companyName: 'Acme',
    projectRepoFolder: '/work/vega', projectLivePreview: false,
    documentCount: 2,
    stepCount: 0,
    stepsDone: 0,
    draftStepCount: 0,
    hasWrapup: false,
    reviewState: 'OPEN',
    reviewActive: false,
    claimedAt: null,
    acceptedAt: null,
    tagId: null,
    tagName: null,
    tagIcon: null,
    tagColor: null,
    graphLaidAt: '2026-10-01T08:00:00Z',
    releaseSkipped: false,
    kind: 'TASK',
    epicId: null, quick: false, autoAccepted: false, dependsOn: [], trackerIssueKey: null, trackerIssueUrl: null, trackerSyncError: null, trackerContentSynced: true, pullRequestNumber: null, pullRequestUrl: null, pullRequestFailure: null, pullRequestMergedAt: null,
    anchor: `task:${id.toUpperCase()}`,
    updatedAt: '2026-10-01T10:00:00Z',
    ...overrides
  }
}

function claimedStep(taskId: string): TaskStep {
  return {
    id: 's1' as TaskStepId, taskId: taskId as TaskId, title: 'Wire the form', guideMarkdown: null, bodyMarkdown: null, state: 'CLAIMED', done: false,
    runningAt: null, claimedAt: '2026-10-01T09:00:00Z', doneAt: null, position: 0, flowX: null, flowY: null, maxVisits: null,
    startsSession: false, principles: [], sessionProvider: null, connectionId: null, passes: [], links: [], visits: [],
    createdAt: '2026-10-01T07:00:00Z', updatedAt: '2026-10-01T07:00:00Z'
  }
}

let pinia: Pinia
let router: Router

function seed() {
  const store = useConsoleStore()
  store.tasks = [makeTask('rk-1'), makeTask('rk-2')]
  store.steps = [claimedStep('rk-1')]
  store.isLoading = false
  store.setTaskStatus = vi.fn().mockResolvedValue(undefined)
  return store
}

async function mountAt(path: string) {
  await router.push(path)
  await router.isReady()
  const wrapper = mount(TaskPage, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: {
        OpenTerminalButton: true,
        LaunchClaudeCodeButton: true,
        TaskPlanTab: { template: '<div data-testid="plan-tab-stub" />' },
        TaskChangesTab: { template: '<div data-testid="changes-tab-stub" />' },
        TaskNotesTab: { template: '<div data-testid="notes-tab-stub" />' },
        TaskDescriptionTab: { template: '<div data-testid="description-tab-stub" />' },
        TaskTimeTab: { template: '<div data-testid="time-tab-stub" />' },
        TaskDeviationsTab: { template: '<div data-testid="deviations-tab-stub" />' },
        TaskDecisionsTab: { template: '<div data-testid="decisions-tab-stub" />' },
        WrapupPane: { template: '<div data-testid="wrapup-pane-stub" />' },
        TaskTokenChip: true
      }
    }
  })
  await flushPromises()
  return wrapper
}

function openSessionOf(taskId: string, kind: Terminal['kind']): void {
  let openInPane: ReturnType<typeof useOpenSessionInPane> | undefined
  const host = {
    setup() {
      openInPane = useOpenSessionInPane()
      return () => null
    }
  }
  mount(host, { global: { plugins: [pinia, router] } })
  openInPane!({ id: 'term-1' as TerminalId, taskId: taskId as TaskId, kind } as Terminal)
}

describe('TaskPage', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    useClaudeResourcesStore().loaded = true
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'work', component: stub },
        { path: '/task/:id/:tab?', name: 'task', component: TaskPage },
        { path: '/console', name: 'console', component: stub },
        { path: '/projects/:id', name: 'project-detail', component: stub }
      ]
    })
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('selects the task the route names and says where it sits and what it is', async () => {
    const store = seed()
    const page = await mountAt('/task/rk-1/description')

    expect(store.selectedTaskId).toBe('rk-1')
    expect(page.get('[data-testid="task-title"]').text()).toBe('[RK-1] Task rk-1')
    expect(page.get('[data-testid="crumb-project"]').text()).toBe('Acme · Vega')
    expect(page.get('[data-testid="task-anchor"]').text()).toBe('/rk task:RK-1')
    expect(page.get('[data-testid="task-status"]').text()).toBe('In progress')
    expect(page.get('[data-testid="task-review-line"]').text()).toBe('1 to review')
  })

  it('puts tag and skills in the title header and prerequisites under the task anchor', async () => {
    seed()
    const page = await mountAt('/task/rk-1/description')

    const header = page.get('[data-testid="task-header"]')
    const identity = page.get('[data-testid="rail-identity"]')
    expect(header.find('[data-testid="task-tag-trigger"]').exists()).toBe(true)
    expect(header.find('[data-testid="skill-add"]').exists()).toBe(true)
    expect(identity.get('[data-testid="task-anchor"]').element.parentElement?.nextElementSibling)
      .toBe(identity.get('[data-testid="task-dependencies"]').element)
  })

  it('lists the eight tabs as links, with Plan counting its steps and turning amber while one waits', async () => {
    seed()
    const page = await mountAt('/task/rk-1/plan')

    const tabs = page.findAll('[role="tab"]')
    expect(tabs.map((tab) => tab.text().replace(/\s*\d+$/, ''))).toEqual(['Description', 'Decisions', 'Plan', 'Changes', 'Wrapup', 'Notes', 'Time', 'Deviations'])
    expect(tabs[1]!.find('[data-testid="sub-nav-count"]').exists()).toBe(false)
    expect(tabs[2]!.get('[data-testid="sub-nav-count"]').text()).toBe('1')
    expect(tabs[5]!.attributes('href')).toBe('/task/rk-1/notes')
    expect(tabs[5]!.get('[data-testid="sub-nav-count"]').text()).toBe('2')
  })

  it('shows the pane each tab names', async () => {
    seed()
    const shown: Record<string, string> = {
      plan: 'plan-tab-stub',
      changes: 'changes-tab-stub',
      wrapup: 'wrapup-pane-stub',
      notes: 'notes-tab-stub',
      description: 'description-tab-stub',
      time: 'time-tab-stub',
      deviations: 'deviations-tab-stub',
      decisions: 'decisions-tab-stub'
    }

    const page = await mountAt('/task/rk-1/description')
    const header = page.get('[data-testid="task-header"]').element
    for (const [tab, testid] of Object.entries(shown)) {
      const previous = page.get('[data-testid="task-tab-body"]').element
      await router.push(`/task/rk-1/${tab}`)
      const body = page.get('[data-testid="task-tab-body"]')
      expect(body.element).not.toBe(previous)
      expect(body.find(`[data-testid="${testid}"]`).exists()).toBe(true)
      expect(page.get('[data-testid="task-header"]').element).toBe(header)
    }
    page.unmount()
  })

  it('opens an epic on its description, which has no plan', async () => {
    const store = seed()
    store.tasks = [makeTask('rk-1', { kind: 'EPIC' })]
    const page = await mountAt('/task/rk-1/plan')

    expect(router.currentRoute.value.fullPath).toBe('/task/rk-1/description')
    expect(page.findAll('[role="tab"]').map((tab) => tab.text())).not.toContain('Plan')
  })

  it('follows a pane opened elsewhere to the tab that shows it', async () => {
    const store = seed()
    await mountAt('/task/rk-1/plan')

    store.openWrapup()
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/task/rk-1/wrapup')
  })

  it('says so when the task does not exist', async () => {
    seed()
    const page = await mountAt('/task/nope/plan')

    expect(page.get('[data-testid="task-missing"]').text()).toContain('No such task.')
  })

  it('follows the route to another task', async () => {
    const store = seed()
    const page = await mountAt('/task/rk-1/plan')

    await router.push('/task/rk-2/plan')
    await flushPromises()

    expect(store.selectedTaskId).toBe('rk-2')
    expect(page.get('[data-testid="task-title"]').text()).toBe('[RK-2] Task rk-2')
  })

  it('follows a task selected elsewhere, as search does, by moving to its page', async () => {
    const store = seed()
    await mountAt('/task/rk-1/plan')

    store.selectTask('rk-2' as TaskId)
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/task/rk-2/description')
  })

  it('lets another task\'s terminal take the screen', async () => {
    const store = seed()
    await mountAt('/task/rk-1/description')

    openSessionOf('rk-2', 'TERMINAL')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('console')
    expect(store.selectedTaskId).toBe('rk-2')
    expect(store.paneFocus).toBe('terminal')
  })

  it('lets another task\'s chat take the screen', async () => {
    const store = seed()
    await mountAt('/task/rk-1/description')

    openSessionOf('rk-2', 'CHAT')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('console')
    expect([store.selectedTaskId, store.paneFocus]).toEqual(['rk-2', 'chat'])
  })

  it('opens a task with no tab on its description', async () => {
    seed()
    const page = await mountAt('/task/rk-1')

    expect(page.find('[data-testid="description-tab-stub"]').exists()).toBe(true)
    expect(page.get('[data-testid="sub-nav-description"]').attributes('aria-selected')).toBe('true')
  })

  it('offers the actions once, on the line of the breadcrumb', async () => {
    seed()
    const page = await mountAt('/task/rk-1')

    expect(page.findAll('[data-testid="task-actions"]')).toHaveLength(1)
    expect(page.get('[data-testid="task-header"]').find('[data-testid="task-actions"]').exists()).toBe(true)
  })

  it('opens the current task in the editor from the header', async () => {
    seed()
    const page = await mountAt('/task/rk-2')
    const editor = useTaskEditor()

    try {
      await page.get('[data-testid="task-header"]').get('[data-testid="task-edit"]').trigger('click')

      expect(editor.editing.value).toMatchObject({ kind: 'task', id: 'rk-2', title: 'Task rk-2' })
    } finally {
      editor.close()
    }
  })

  it('shows the task manager issue and the pull request in the header when the task has them', async () => {
    const store = seed()
    store.tasks = [
      makeTask('rk-1', {
        trackerIssueKey: 'VEGA-9', trackerIssueUrl: 'https://tracker.example/VEGA-9', trackerContentSynced: false,
        pullRequestNumber: 5, pullRequestUrl: 'https://github.com/acme/app/pull/5'
      })
    ]
    const page = await mountAt('/task/rk-1')
    const header = page.get('[data-testid="task-header"]')

    expect(header.get('[data-testid="tracker-sync"]').attributes('data-state')).toBe('pending')
    expect(header.get('[data-testid="tracker-issue-link"]').attributes('href')).toBe('https://tracker.example/VEGA-9')
    expect(header.get('[data-testid="pull-request-link"]').attributes('href')).toBe('https://github.com/acme/app/pull/5')
  })

  it('shows neither mark for a task with no issue and no pull request', async () => {
    seed()
    const page = await mountAt('/task/rk-1')

    expect(page.find('[data-testid="tracker-sync"]').exists()).toBe(false)
    expect(page.find('[data-testid="pull-request-link"]').exists()).toBe(false)
  })

  it('changes the status from the pill and confirms it', async () => {
    const store = seed()
    const page = await mountAt('/task/rk-1/description')

    await page.get('[data-testid="task-status"]').trigger('click')
    const items = page.findAll('[data-testid="popover-menu-item"]')
    await items.find((item) => item.text() === 'Blocked')!.trigger('click')
    await flushPromises()

    expect(store.setTaskStatus).toHaveBeenCalledWith('rk-1', 'BLOCKED')
    expect(useToastStore().toasts.some((toast) => toast.message === 'Status set to blocked')).toBe(true)
  })
})
