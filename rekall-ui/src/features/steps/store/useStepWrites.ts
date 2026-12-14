import {
  chooseSessionProvider as apiChooseSessionProvider,
  createStep as apiCreateStep,
  deleteStep as apiDeleteStep,
  decideStepClaim as apiDecideStepClaim,
  fetchSteps,
  moveStep as apiMoveStep,
  patchStep as apiPatchStep,
  sendBackStep as apiSendBackStep,
  setStepSession as apiSetStepSession
} from '@/features/steps/api/steps.api'
import type { ClaimDecision } from '@/features/review/model/claim-decision'
import type { TaskStepPatch } from '@/features/steps/api/steps.api'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskId, TaskStepId } from '@/model/branded'
import type { ConsoleState } from '../../../stores/console/console-state'
import type { useTimers } from '../../time/store/useTimers'
import { trackSave, upsertById } from '../../../stores/console/rows'

/**
 * The checklist rows and the step counts each task carries. Every change to a task's rows is
 * stamped, so a snapshot read from the server never replaces rows a newer update has set.
 */
export function useStepRows(state: ConsoleState) {
  const { tasks, steps } = state
  const changeStamps = new Map<TaskId, number>()
  let latestStamp = 0

  function stampChange(taskId: TaskId): void {
    changeStamps.set(taskId, ++latestStamp)
  }

  function countsOf(taskId: TaskId, rows: TaskStep[]) {
    const own = rows.filter((step) => step.taskId === taskId)
    const checklist = own.filter((step) => step.state !== 'DRAFT')
    return {
      stepCount: checklist.length,
      stepsDone: checklist.filter((step) => step.done).length,
      draftStepCount: own.length - checklist.length
    }
  }

  function recountSteps(taskId: TaskId): void {
    tasks.value = tasks.value.map((task) =>
      task.id === taskId ? { ...task, ...countsOf(taskId, steps.value) } : task
    )
  }

  function recountEveryTask(): void {
    tasks.value = tasks.value.map((task) => ({ ...task, ...countsOf(task.id, steps.value) }))
  }

  function replaceTaskSteps(taskId: TaskId, incoming: TaskStep[]): void {
    steps.value = [...steps.value.filter((step) => step.taskId !== taskId), ...incoming]
    stampChange(taskId)
    recountSteps(taskId)
  }

  function tasksChangedSince(stamp: number): Set<TaskId> {
    return new Set([...changeStamps].filter(([, changedAt]) => changedAt > stamp).map(([taskId]) => taskId))
  }

  async function reconcileSteps(): Promise<void> {
    const readStartedAt = latestStamp
    const persisted = await fetchSteps()
    const newer = tasksChangedSince(readStartedAt)
    steps.value = [
      ...persisted.filter((step) => !newer.has(step.taskId)),
      ...steps.value.filter((step) => newer.has(step.taskId))
    ]
    recountEveryTask()
  }

  return { stampChange, recountSteps, recountEveryTask, replaceTaskSteps, reconcileSteps }
}

/** A task's checklist writes. Tasks carry their step counts, so every change recounts the task it is on. */
export function useStepWrites(
  state: ConsoleState,
  timers: ReturnType<typeof useTimers>,
  rows: ReturnType<typeof useStepRows>
) {
  const { steps, saveState } = state
  const { stampChange, recountSteps, replaceTaskSteps } = rows

  function upsertStep(step: TaskStep): void {
    steps.value = upsertById(steps.value, step, 'last')
    stampChange(step.taskId)
    recountSteps(step.taskId)
  }

  function applyStepEvent(taskId: TaskId, incoming: TaskStep[]): void {
    replaceTaskSteps(taskId, incoming)
  }

  async function addStep(taskId: TaskId, title: string, bodyMarkdown?: string): Promise<TaskStep> {
    const created = await apiCreateStep(taskId, title, bodyMarkdown)
    upsertStep(created)
    await timers.resumeTimerOnWork(taskId)
    return created
  }

  /** Accepting a claim stops the timer on the server; editing the text is working on the task. */
  async function saveStep(id: TaskStepId, patch: TaskStepPatch): Promise<void> {
    const before = steps.value.find((candidate) => candidate.id === id)
    const saved = await trackSave(saveState, async () => {
      const patched = await apiPatchStep(id, patch)
      upsertStep(patched)
      return patched
    })
    if (before?.state === 'CLAIMED' && saved.state === 'DONE')
      await timers.rereadTimerStoppedByAccept(saved.taskId)
    if (patch.title !== undefined || patch.guideMarkdown !== undefined || patch.bodyMarkdown !== undefined)
      await timers.resumeTimerOnWork(saved.taskId)
  }

  function toggleStep(id: TaskStepId): Promise<void> {
    const step = steps.value.find((candidate) => candidate.id === id)
    if (!step) return Promise.resolve()
    return saveStep(id, { done: !step.done })
  }

  /** A claim sent back keeps what it worked from as a pass; the detail it returns empty is the feedback. */
  async function sendBackStep(id: TaskStepId): Promise<void> {
    upsertStep(await apiSendBackStep(id))
  }

  async function decideStepClaim(id: TaskStepId, decision: ClaimDecision): Promise<string> {
    const saved = await apiDecideStepClaim(id, decision)
    upsertStep(saved)
    return saved.updatedAt
  }

  async function moveStep(id: TaskStepId, position: number): Promise<void> {
    const step = steps.value.find((candidate) => candidate.id === id)
    if (!step) return
    const reordered = await apiMoveStep(id, position)
    replaceTaskSteps(step.taskId, reordered)
  }

  async function beginStepSession(id: TaskStepId, startsSession: boolean): Promise<void> {
    const step = steps.value.find((candidate) => candidate.id === id)
    if (!step) return
    const regrouped = await apiSetStepSession(id, startsSession)
    replaceTaskSteps(step.taskId, regrouped)
  }

  async function chooseSessionProvider(id: TaskStepId, provider: SessionProvider): Promise<void> {
    const step = steps.value.find((candidate) => candidate.id === id)
    if (!step) return
    const regrouped = await trackSave(saveState, () => apiChooseSessionProvider(id, provider))
    replaceTaskSteps(step.taskId, regrouped)
  }

  async function removeStep(id: TaskStepId): Promise<void> {
    const step = steps.value.find((candidate) => candidate.id === id)
    if (!step) return
    await apiDeleteStep(id)
    steps.value = steps.value.filter((candidate) => candidate.id !== id)
    stampChange(step.taskId)
    recountSteps(step.taskId)
  }

  return {
    applyStepEvent,
    addStep,
    saveStep,
    toggleStep,
    acceptStep: (id: TaskStepId) => saveStep(id, { done: true }),
    reopenStep: (id: TaskStepId) => saveStep(id, { done: false }),
    sendBackStep,
    decideStepClaim,
    promoteStep: (id: TaskStepId) => saveStep(id, { draft: false }),
    returnStepToDraft: (id: TaskStepId) => saveStep(id, { draft: true }),
    moveStep,
    beginStepSession,
    chooseSessionProvider,
    removeStep
  }
}
