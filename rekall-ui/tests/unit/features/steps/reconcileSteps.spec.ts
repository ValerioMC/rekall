import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { fetchSteps, patchStep } from '@/features/steps/api/steps.api'
import { useConsoleStore } from '@/stores/console.store'
import { taskFixture } from '../../support/taskFixture'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskId, TaskStepId } from '@/model/branded'

vi.mock('@/features/steps/api/steps.api', () => ({ fetchSteps: vi.fn(), patchStep: vi.fn() }))
vi.mock('@/features/time/api/time-entries.api', () => ({ fetchTimeEntries: vi.fn(async () => []) }))

const TASK = 't1' as TaskId
const OTHER = 't2' as TaskId

function step(id: string, taskId: TaskId, state: TaskStep['state'], position = 0): TaskStep {
  return {
    id: id as TaskStepId,
    taskId,
    title: id,
    guideMarkdown: null,
    bodyMarkdown: null,
    state,
    done: state === 'DONE',
    runningAt: null,
    claimedAt: null,
    doneAt: null,
    position,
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

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => (resolve = done))
  return { promise, resolve }
}

describe('reconcileSteps', () => {
  let store: ReturnType<typeof useConsoleStore>

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useConsoleStore()
    store.tasks = [
      { ...taskFixture(TASK), status: 'BLOCKED' },
      { ...taskFixture(OTHER), stepCount: 1, stepsDone: 0 }
    ]
    store.steps = [step('a', TASK, 'RUNNING'), step('b', TASK, 'OPEN', 1), step('x', OTHER, 'OPEN')]
  })

  it('takes the saved checklists, recounts every task and leaves the stored status alone', async () => {
    vi.mocked(fetchSteps).mockResolvedValue([step('a', TASK, 'CLAIMED'), step('b', TASK, 'CLAIMED', 1)])

    await store.reconcileSteps()

    expect(store.steps.map((row) => row.state)).toEqual(['CLAIMED', 'CLAIMED'])
    const [claimed, emptied] = store.tasks
    expect([claimed!.stepCount, claimed!.stepsDone, claimed!.status]).toEqual([2, 0, 'BLOCKED'])
    expect([emptied!.stepCount, emptied!.stepsDone]).toEqual([0, 0])
  })

  it('drops a step the saved checklist no longer has, and a whole list that went empty', async () => {
    vi.mocked(fetchSteps).mockResolvedValue([step('a', TASK, 'RUNNING')])

    await store.reconcileSteps()

    expect(store.steps.map((row) => row.id)).toEqual(['a'])
  })

  it('keeps what it holds when the read fails', async () => {
    vi.mocked(fetchSteps).mockRejectedValue(new Error('offline'))
    const before = store.steps

    await expect(store.reconcileSteps()).rejects.toThrow('offline')

    expect(store.steps).toBe(before)
  })

  it('does not let a snapshot read before a newer live frame undo that frame', async () => {
    const snapshot = deferred<TaskStep[]>()
    vi.mocked(fetchSteps).mockReturnValue(snapshot.promise)

    const reading = store.reconcileSteps()
    store.applyStepEvent(TASK, [step('a', TASK, 'CLAIMED'), step('b', TASK, 'CLAIMED', 1)])
    snapshot.resolve([step('a', TASK, 'RUNNING'), step('x', OTHER, 'DONE')])
    await reading

    expect(store.steps.filter((row) => row.taskId === TASK).map((row) => row.state)).toEqual(['CLAIMED', 'CLAIMED'])
    expect(store.steps.find((row) => row.id === ('x' as TaskStepId))?.state).toBe('DONE')
    expect(store.tasks.find((row) => row.id === TASK)?.stepCount).toBe(2)
  })

  it('does not let a stale snapshot undo a step write that succeeded during the read', async () => {
    const snapshot = deferred<TaskStep[]>()
    vi.mocked(fetchSteps).mockReturnValue(snapshot.promise)
    vi.mocked(patchStep).mockResolvedValue(step('a', TASK, 'DONE'))

    const reading = store.reconcileSteps()
    await store.acceptStep('a' as TaskStepId)
    snapshot.resolve([step('a', TASK, 'CLAIMED'), step('b', TASK, 'OPEN', 1)])
    await reading

    expect(store.steps.find((row) => row.id === ('a' as TaskStepId))?.state).toBe('DONE')
  })

  it('applies a snapshot read after a write that finished before the read began', async () => {
    vi.mocked(patchStep).mockResolvedValue(step('a', TASK, 'DONE'))
    await store.acceptStep('a' as TaskStepId)
    vi.mocked(fetchSteps).mockResolvedValue([step('a', TASK, 'CLAIMED')])

    await store.reconcileSteps()

    expect(store.steps.map((row) => row.state)).toEqual(['CLAIMED'])
  })
})
