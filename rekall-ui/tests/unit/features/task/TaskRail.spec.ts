import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import TaskRail from '@/features/task/components/TaskRail.vue'
import { installStorage } from '../../support/memoryStorage'
import { fetchTaskBranch } from '@/features/worktree/api/taskBranch.api'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { useConsoleStore } from '@/stores/console.store'
import { useClaudeResourcesStore } from '@/features/claude-resources/store/claudeResources.store'
import { taskRows } from '@/features/task/lib/task-rows'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { CommitReference } from '@/features/commits/model/commitReference'
import type { TaskBranch } from '@/features/worktree/model/taskBranch'
import type { ProjectId, TaskId } from '@/model/branded'
import { step } from '../project/project-task-fixtures'

vi.mock('@/features/context/api/context.api', () => ({ fetchContextSize: vi.fn(() => new Promise(() => undefined)) }))
vi.mock('@/features/worktree/api/taskBranch.api', () => ({ fetchTaskBranch: vi.fn() }))
vi.mock('@/features/dependency/api/dependencies.api')
vi.mock('vue-router', () => ({ useRouter: () => ({}) }))

const taskId = 't1' as TaskId

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: taskId,
    label: 'rail',
    code: 'RK-1',
    title: 'Rail',
    status: 'TODO',
    projectId: 'p1' as ProjectId,
    tagId: null,
    tagName: null,
    tagIcon: null,
    tagColor: null,
    stepCount: 0,
    stepsDone: 0,
    reviewState: 'OPEN',
    kind: 'TASK',
    anchor: 'task:RK-1',
    updatedAt: '2026-10-01T10:00:00Z',
    ...overrides
  } as Task
}

function commit(): CommitReference {
  return {
    id: 'c1',
    taskId,
    stepId: null,
    stepTitle: null,
    componentId: null,
    componentName: null,
    commitHash: 'abc1234def',
    comment: 'Wire up the button',
    inContext: false,
    createdAt: '2026-09-14T10:00:00Z'
  }
}

function branch(): TaskBranch {
  return {
    branch: 'rekall/rail',
    commitsAhead: 1,
    changedFiles: [],
    mergesCleanly: true,
    worktreeFolder: '/work/rail',
    hasUnsavedChanges: false
  }
}

function hidden(element: Element): boolean {
  return (element as HTMLElement).style.display === 'none'
}

async function render(props: { onPlan?: boolean; overlay?: boolean } = {}, shown: Task = task(), steps: TaskStep[] = []) {
  const store = useConsoleStore()
  store.tasks = [shown]
  store.selectTask(taskId)
  const row = taskRows([shown], steps, () => 0)[0]!
  const wrapper = mount(TaskRail, { props: { row, ...props } })
  await flushPromises()
  return wrapper
}

describe('TaskRail', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    useClaudeResourcesStore().loaded = true
    vi.mocked(fetchTaskBranch).mockReset().mockResolvedValue(null)
  })

  it('groups prerequisites with the task anchor and hides Git while the task has no branch or commit', async () => {
    const wrapper = await render()

    expect(wrapper.find('[data-testid="rail-identity"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="rail-identity"]').find('[data-testid="task-dependencies"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="rail-labels"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="rail-context"]').exists()).toBe(true)
    expect(hidden(wrapper.get('[data-testid="rail-git"]').element)).toBe(true)
  })

  it('keeps the stored status apart from the step a session works and the claim that waits', async () => {
    const steps = [{ ...step('s1', 't1', 'CLAIMED'), title: 'Create the mockup' }, { ...step('s2', 't1', 'RUNNING'), title: 'Wire the filter', position: 1 }]
    const wrapper = await render({}, task({ status: 'BLOCKED', stepCount: 2 }), steps)

    const identity = wrapper.get('[data-testid="rail-identity"]')
    expect(identity.get('[data-testid="status-pill"]').text()).toBe('Blocked')
    expect(identity.get('[data-testid="task-session-line"]').text()).toBe('Working on step 2 · Wire the filter')
    expect(identity.get('[data-testid="task-review-line"]').text()).toBe('1 to review')
    expect(identity.text()).toContain('/rk task:RK-1')
  })

  it('reads None on the Session and Review lines of a quiet task, and Task handed in for a whole-task claim', async () => {
    const quiet = await render()

    expect(quiet.get('[data-testid="task-session-line"]').text()).toBe('None')
    expect(quiet.get('[data-testid="task-review-line"]').text()).toBe('None')

    const handedIn = await render({}, task({ reviewActive: true, reviewState: 'CLAIMED' }))

    expect(handedIn.get('[data-testid="status-pill"]').text()).toBe('To do')
    expect(handedIn.get('[data-testid="task-review-line"]').text()).toBe('Task handed in')
  })

  it('shows Git with the branch and the commits the task has', async () => {
    vi.mocked(fetchTaskBranch).mockResolvedValue(branch())
    useConsoleStore().commitReferences = [commit()]
    const wrapper = await render()

    const git = wrapper.get('[data-testid="rail-git"]')
    expect(hidden(git.element)).toBe(false)
    expect(git.get('[data-testid="branch-name"]').text()).toBe('rekall/rail')
    expect(git.find('[data-testid="commit-rail"]').exists()).toBe(true)
  })

  it('starts folded on the Plan tab with its own remembered choice, apart from the other tabs', async () => {
    const wrapper = await render({ onPlan: true })

    expect(wrapper.get('[data-testid="task-rail"]').attributes('data-collapsed')).toBe('true')

    await wrapper.get('[data-testid="task-rail-toggle"]').trigger('click')

    expect(usePreferencesStore().planRailCollapsed).toBe(false)
    expect(usePreferencesStore().taskRailCollapsed).toBe(false)
    expect(wrapper.find('[data-testid="rail-identity"]').exists()).toBe(true)
  })

  it('folds to an icon bar with the choice remembered, and opens again from an icon', async () => {
    const wrapper = await render()

    await wrapper.get('[data-testid="task-rail-toggle"]').trigger('click')

    expect(usePreferencesStore().taskRailCollapsed).toBe(true)
    expect(wrapper.get('[data-testid="task-rail"]').attributes('data-collapsed')).toBe('true')
    expect(wrapper.find('[data-testid="rail-identity"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="task-rail-icons"]').text()).toContain('Context')

    await wrapper.get('[data-testid="task-rail-icons"] button').trigger('click')

    expect(usePreferencesStore().taskRailCollapsed).toBe(false)
    expect(wrapper.find('[data-testid="rail-identity"]').exists()).toBe(true)
  })

  it('stays an icon bar in a narrow column and opens over the tab without changing the remembered choice', async () => {
    const wrapper = await render({ overlay: true })
    const rail = (): string => wrapper.get('[data-testid="task-rail"]').attributes('data-collapsed')!

    expect(rail()).toBe('true')
    expect(wrapper.get('[data-testid="task-rail"]').classes()).toContain('absolute')

    await wrapper.get('[data-testid="task-rail-toggle"]').trigger('click')

    expect(rail()).toBe('false')
    expect(wrapper.find('[data-testid="rail-identity"]').exists()).toBe(true)
    expect(usePreferencesStore().taskRailCollapsed).toBe(false)

    await wrapper.get('[data-testid="task-rail-toggle"]').trigger('click')

    expect(rail()).toBe('true')
    expect(usePreferencesStore().taskRailCollapsed).toBe(false)
  })
})
