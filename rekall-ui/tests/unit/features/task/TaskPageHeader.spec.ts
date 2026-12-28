import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils'
import TaskPageHeader from '@/features/task/components/TaskPageHeader.vue'
import type { Task } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { ProjectId, TaskId, TerminalId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'
import { installStorage } from '../../support/memoryStorage'

const TASK = 'task-1' as TaskId
const PROJECT = 'proj-1' as ProjectId

function taskRecord(over: Partial<Task> = {}): Task {
  return {
    id: TASK,
    projectId: PROJECT,
    code: 'RV-346',
    title: 'Keep the header compact',
    status: 'IN_PROGRESS',
    projectTitle: 'Rekall vR',
    companyName: 'VFORGE',
    projectRepoFolder: '/work/rekall',
    kind: 'TASK',
    dependsOn: [],
    anchor: 'task:RV-346',
    reviewState: 'OPEN',
    reviewActive: false,
    ...over
  } as Task
}

const stubs = {
  RouterLink: RouterLinkStub,
  TaskEditButton: true,
  LogCommitButton: true,
  AddToKnowledgeKey: true,
  LaunchClaudeCodeButton: true,
  TaskPreviewControl: true,
  OpenTerminalButton: true,
  ConvertToEpicButton: true,
  TaskDeleteButton: true,
  TaskTrackerMark: true,
  PullRequestMark: true,
  TaskLabelsStrip: true
}

describe('TaskPageHeader', () => {
  let pinia: Pinia
  let wrapper: VueWrapper | null = null

  beforeEach(() => {
    installStorage()
    pinia = createPinia()
    setActivePinia(pinia)
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
  })

  function render(over: Partial<Task> = {}): VueWrapper {
    const shown = taskRecord(over)
    useConsoleStore().tasks = [shown]
    wrapper = mount(TaskPageHeader, {
      props: { task: shown },
      global: { plugins: [pinia], stubs }
    })
    return wrapper
  }

  it('omits the inline refusal line while a session is working and keeps the reason on the Talk key tooltip', () => {
    useConsoleStore().steps = [{ taskId: TASK, state: 'RUNNING' } as TaskStep]

    const header = render()

    expect(header.find('[data-testid="talk-reason"]').exists()).toBe(false)
    const talkKey = header.get<HTMLButtonElement>('[data-testid="talk-key"]')
    expect(talkKey.element.disabled).toBe(true)
    expect(talkKey.element.parentElement?.getAttribute('title')).toBe(
      'A session is working on this task. Talk opens when it stops.'
    )
  })

  it('omits the inline refusal line while a terminal session is open on the task', () => {
    useTerminalStore().terminals = [
      { id: 'term-1' as TerminalId, taskId: TASK, projectId: PROJECT, live: true, kind: 'TERMINAL' } as Terminal
    ]

    const header = render()

    expect(header.find('[data-testid="talk-reason"]').exists()).toBe(false)
    const talkKey = header.get<HTMLButtonElement>('[data-testid="talk-key"]')
    expect(talkKey.element.disabled).toBe(true)
    expect(talkKey.element.parentElement?.getAttribute('title')).toBe(
      'A terminal session is open on this task. Close it to talk.'
    )
  })

  it('still shows the missing folder notice when the project has no folder', () => {
    const header = render({ projectRepoFolder: null })

    expect(header.get('[data-testid="task-folder-reason"]').text()).toBe(
      "Set this project's folder on its page to open a session from it"
    )
  })
})
