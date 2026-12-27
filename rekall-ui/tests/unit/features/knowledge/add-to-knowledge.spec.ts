import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import type * as VueRouter from 'vue-router'
import { openTerminal } from '@/features/claude/api/terminal.api'
import TaskActions from '@/features/task/components/TaskActions.vue'
import TaskPageHeader from '@/features/task/components/TaskPageHeader.vue'
import TaskPlanTab from '@/features/task/components/TaskPlanTab.vue'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import type { Task } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskStep, TaskStepState } from '@/features/steps/model/task-step'
import type { TaskId, TaskStepId } from '@/model/branded'

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof VueRouter>()),
  useRouter: () => ({ push: vi.fn(), currentRoute: { value: { name: 'task' } } })
}))
vi.mock('@/features/claude/api/terminal.api', () => ({
  openTerminal: vi.fn(),
  fetchTerminals: vi.fn(async () => []),
  closeTerminal: vi.fn(),
  sendTerminalInput: vi.fn()
}))
vi.mock('@/features/adherence/api/adherence.api', () => ({
  fetchTaskAdherence: vi.fn(async () => ({
    stepsTotal: 0, stepsDone: 0, stepsClaimed: 0, acceptedFirstTime: 0, sentBack: 0, passesTotal: 0,
    firstTimeShare: null, deviations: 0, deviationSteps: [], visits: []
  }))
}))

const TASK = 't1' as TaskId

const task = (over: Partial<Task> = {}): Task =>
  ({
    id: TASK, code: 'VG-12', title: 'Monitor the payment service', status: 'IN_PROGRESS', projectTitle: 'Vega',
    companyName: 'Acme', projectRepoFolder: '/work/vega', kind: 'TASK', dependsOn: [], anchor: 'task:VG-12',
    reviewState: 'OPEN', reviewActive: false, ...over
  }) as Task

const step = (id: string, position: number, state: TaskStepState): TaskStep =>
  ({
    id: id as TaskStepId, taskId: TASK, title: `Step ${id}`, bodyMarkdown: null, state, done: state === 'DONE',
    claimedAt: state === 'CLAIMED' ? '2026-10-01T09:00:00Z' : null, doneAt: null, runningAt: null, position,
    startsSession: false, principles: [], connectionId: null, passes: [], links: [], visits: []
  }) as unknown as TaskStep

let pinia: Pinia

const stubs = {
  RouterLink: RouterLinkStub,
  AppMarkdownEditor: true,
  OpenTerminalButton: true,
  LaunchClaudeCodeButton: true,
  LogCommitButton: true,
  ConvertToEpicButton: true,
  TaskDeleteButton: true,
  TaskTrackerMark: true,
  PullRequestMark: true,
  CommitReferenceList: true,
  TaskBranchPanel: true,
  GraphAttachPanel: true,
  StepFlowView: true
}

const requested = (): unknown[] => vi.mocked(openTerminal).mock.calls.map(([target, input]) => [target, input.mode, input.step])

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.mocked(openTerminal).mockReset()
  vi.mocked(openTerminal).mockResolvedValue({ id: 't-1', kind: 'TERMINAL' } as unknown as Terminal)
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Add to knowledge', () => {
  it.each(['IN_PROGRESS', 'DONE'] as const)('asks a session about the whole task from its page, %s too', async (status) => {
    const actions = mount(TaskActions, { props: { task: task({ status }) }, global: { plugins: [pinia], stubs } })

    await actions.get('[data-testid="add-to-knowledge"]').trigger('click')
    await flushPromises()

    expect(requested()).toEqual([[{ taskId: TASK }, 'ENRICH', undefined]])
    expect(useToastStore().toasts[0]?.message).toBe('A session is working out what this task adds to the knowledge base.')
  })

  it('asks about the open step by its checklist number, drafts not counted', async () => {
    const store = useConsoleStore()
    store.tasks = [task()]
    store.selectedTaskId = TASK
    store.steps = [step('s1', 0, 'DONE'), step('d1', 1, 'DRAFT'), step('s2', 2, 'CLAIMED')]
    store.isLoading = false
    const tab = mount(TaskPlanTab, { props: { task: task() }, attachTo: document.body, global: { plugins: [pinia], stubs } })

    await tab.get('[data-testid="plan-review-next"]').trigger('click')
    await tab.get('[data-testid="decision-panel"] [data-testid="add-to-knowledge"]').trigger('click')
    await flushPromises()

    expect(requested()).toEqual([[{ taskId: TASK }, 'ENRICH', 2]])
  })

  it('cannot be pressed without a project folder, and says why on the task page', () => {
    const header = mount(TaskPageHeader, {
      props: { task: task({ projectRepoFolder: null }) },
      global: { plugins: [pinia], stubs }
    })

    expect(header.get('[data-testid="add-to-knowledge"]').attributes('disabled')).toBeDefined()
    expect(header.get('[data-testid="task-folder-reason"]').text()).toBe(
      "Set this project's folder on its page to open a session from it"
    )
  })
})
