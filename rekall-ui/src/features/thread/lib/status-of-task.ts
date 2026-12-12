import type { Task } from '@/features/catalog/model/catalog'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { Terminal } from '@/features/claude/model/terminal'
import { groupBySession } from '@/features/steps/lib/step-sessions'
import type { TaskStep, TaskStepState } from '@/features/steps/model/task-step'
import type { TaskId } from '@/model/branded'

export type StatusState = 'working' | 'waiting' | 'review' | 'stuck' | 'idle' | 'ended'

/** The one thing the person can do from the status; a session has no question apart from an approval. */
export type StatusAction = 'approve' | 'review'

export interface StatusPlace {
  readonly stepNumber: number | null
  readonly total: number
}

/** What the dock says about one piece of live work: a task, or a session on a project alone. */
export interface TaskStatus {
  /** The task's id, or the session's when it runs on no task. */
  readonly key: string
  readonly taskId: TaskId | null
  readonly session: Terminal
  readonly state: StatusState
  readonly action: StatusAction | null
  readonly code: string
  readonly place: StatusPlace | null
  readonly stepStates: readonly TaskStepState[]
  /** The provider the previous session of the plan ran on, while this one has only just taken over. */
  readonly renewedFrom: SessionProvider | null
}

export interface StatusInput {
  readonly sessions: readonly Terminal[]
  readonly tasks: readonly Task[]
  readonly steps: readonly TaskStep[]
  readonly claimedTaskIds: ReadonlySet<TaskId>
  /** The task, or the project chat, whose full thread is on screen: its status steps aside. */
  readonly shownKey: string | null
  readonly now: number
}

export const STUCK_AFTER_MS = 5 * 60_000
export const ENDED_SHOWN_FOR_MS = 10 * 60_000
export const RENEWED_SHOWN_FOR_MS = 10 * 60_000

const RANK: Readonly<Record<StatusState, number>> = { waiting: 0, review: 1, ended: 2, stuck: 3, working: 4, idle: 5 }

/** Every piece of live work, the one that needs the person first. */
export function statusesOf(input: StatusInput): TaskStatus[] {
  const statuses = [...groupByKey(input.sessions.filter((session) => isInScope(session, input.now))).entries()]
    .filter(([key]) => key !== input.shownKey)
    .map(([key, sessions]) => statusOfGroup(key, sessions, input))
  return statuses.sort((a, b) => RANK[a.state] - RANK[b.state] || b.session.startedAt.localeCompare(a.session.startedAt))
}

function isInScope(session: Terminal, now: number): boolean {
  if (session.live) return true
  return session.chatState === 'ended' && now - Date.parse(session.lastActivityAt) < ENDED_SHOWN_FOR_MS
}

function groupByKey(sessions: readonly Terminal[]): Map<string, Terminal[]> {
  const groups = new Map<string, Terminal[]>()
  for (const session of sessions) {
    const key = session.taskId ?? session.id
    groups.set(key, [...(groups.get(key) ?? []), session])
  }
  return groups
}

function statusOfGroup(key: string, sessions: readonly Terminal[], input: StatusInput): TaskStatus {
  const session = leadSession(sessions)
  const task = session.taskId ? input.tasks.find((candidate) => candidate.id === session.taskId) : undefined
  const checklist = session.taskId ? checklistOf(input.steps, session.taskId) : []
  const claimed = session.taskId !== null && input.claimedTaskIds.has(session.taskId)
  const state = stateOf(session, claimed, checklist, input.now)
  return {
    key,
    taskId: session.taskId,
    session,
    state,
    action: actionOf(state),
    code: task?.code ?? session.taskCode ?? session.projectLabel,
    place: placeOf(checklist, state),
    stepStates: checklist.map((step) => step.state),
    renewedFrom: renewedFrom(checklist, session, input.now)
  }
}

function leadSession(sessions: readonly Terminal[]): Terminal {
  const newest = [...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  return newest.find((session) => session.live) ?? newest[0]!
}

function checklistOf(steps: readonly TaskStep[], taskId: TaskId): TaskStep[] {
  return steps.filter((step) => step.taskId === taskId && step.state !== 'DRAFT')
}

function stateOf(session: Terminal, claimed: boolean, checklist: readonly TaskStep[], now: number): StatusState {
  if (session.awaitingPermission || session.chatState === 'waiting') return 'waiting'
  if (claimed) return 'review'
  if (session.chatState === 'ended') return 'ended'
  if (session.chatState === 'idle') return 'idle'
  if (session.chatState === 'working') return now - Date.parse(session.lastActivityAt) > STUCK_AFTER_MS ? 'stuck' : 'working'
  return checklist.length === 0 || checklist.some((step) => step.state === 'RUNNING') ? 'working' : 'idle'
}

function actionOf(state: StatusState): StatusAction | null {
  if (state === 'waiting') return 'approve'
  if (state === 'review') return 'review'
  return null
}

function placeOf(checklist: readonly TaskStep[], state: StatusState): StatusPlace | null {
  if (checklist.length === 0) return null
  const wanted: TaskStepState = state === 'review' ? 'CLAIMED' : 'RUNNING'
  const here = checklist.find((step) => step.state === wanted) ?? checklist.find((step) => step.state === 'OPEN') ?? null
  return { stepNumber: here ? checklist.indexOf(here) + 1 : null, total: checklist.length }
}

function renewedFrom(checklist: readonly TaskStep[], session: Terminal, now: number): SessionProvider | null {
  if (now - Date.parse(session.startedAt) >= RENEWED_SHOWN_FOR_MS) return null
  const groups = groupBySession(checklist)
  const livePlace = groups.findIndex((group) => group.steps.some((step) => step.state === 'RUNNING'))
  const previous = livePlace > 0 ? groups[livePlace - 1]!.provider : null
  return previous !== null && previous !== session.provider ? previous : null
}
