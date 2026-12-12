import { describe, expect, it } from 'vitest'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStep, TaskStepState } from '@/features/steps/model/task-step'
import {
  ENDED_SHOWN_FOR_MS,
  STUCK_AFTER_MS,
  statusesOf,
  type StatusInput
} from '@/features/thread/lib/status-of-task'
import type { TaskId, TaskStepId, TerminalId } from '@/model/branded'
import { chatSession } from '../chat/support'

const NOW = Date.parse('2026-12-12T12:00:00Z')
const RV_231 = 'task-231' as TaskId
const RV_224 = 'task-224' as TaskId

function at(minutesAgo: number): string {
  return new Date(NOW - minutesAgo * 60_000).toISOString()
}

function task(id: TaskId, code: string): Task {
  return { id, code, title: `Title of ${code}` } as Task
}

function step(taskId: TaskId, position: number, state: TaskStepState, over: Partial<TaskStep> = {}): TaskStep {
  return {
    id: `${taskId}-s${position}` as TaskStepId,
    taskId,
    title: `Step ${position}`,
    state,
    position,
    startsSession: false,
    sessionProvider: null,
    ...over
  } as TaskStep
}

function input(over: Partial<StatusInput> = {}): StatusInput {
  return {
    sessions: [],
    tasks: [task(RV_231, 'RV-231'), task(RV_224, 'RV-224')],
    steps: [],
    claimedTaskIds: new Set(),
    shownKey: null,
    now: NOW,
    ...over
  }
}

function session(over: Parameters<typeof chatSession>[0] = {}) {
  return chatSession({ taskId: RV_231, startedAt: at(30), lastActivityAt: at(1), chatState: 'working', ...over })
}

describe('statusesOf', () => {
  it('shows nothing while no session is live', () => {
    expect(statusesOf(input({ sessions: [session({ live: false, chatState: null })] }))).toEqual([])
  })

  it('reads the state a chat announced', () => {
    const states = [
      statusesOf(input({ sessions: [session({ chatState: 'working' })] }))[0]!.state,
      statusesOf(input({ sessions: [session({ chatState: 'idle' })] }))[0]!.state,
      statusesOf(input({ sessions: [session({ chatState: 'waiting' })] }))[0]!.state
    ]

    expect(states).toEqual(['working', 'idle', 'waiting'])
  })

  it('offers Approve while an approval waits, whatever the announced state says', () => {
    const [status] = statusesOf(input({ sessions: [session({ awaitingPermission: true, chatState: 'working' })] }))

    expect(status).toMatchObject({ state: 'waiting', action: 'approve' })
  })

  it('offers Review on a task with a claimed step, over a session that is only working', () => {
    const steps = [step(RV_231, 1, 'DONE'), step(RV_231, 2, 'CLAIMED'), step(RV_231, 3, 'OPEN')]
    const [status] = statusesOf(input({ sessions: [session()], steps, claimedTaskIds: new Set([RV_231]) }))

    expect(status).toMatchObject({ state: 'review', action: 'review', place: { stepNumber: 2, total: 3 } })
  })

  it('never offers a key for a session that is working, idle, stuck or ended', () => {
    const quiet = [
      session({ chatState: 'working' }),
      session({ chatState: 'idle' }),
      session({ chatState: 'working', lastActivityAt: at(STUCK_AFTER_MS / 60_000 + 1) }),
      session({ chatState: 'ended', live: false })
    ]

    expect(quiet.map((one) => statusesOf(input({ sessions: [one] }))[0]!.action)).toEqual([null, null, null, null])
  })

  it('calls a working chat stuck once it has been silent past the limit', () => {
    const [status] = statusesOf(input({ sessions: [session({ lastActivityAt: at(STUCK_AFTER_MS / 60_000 + 1) })] }))

    expect(status!.state).toBe('stuck')
  })

  it('keeps a session that just ended, and drops it once the window has passed', () => {
    const justEnded = session({ live: false, chatState: 'ended', lastActivityAt: at(2) })
    const longEnded = session({ live: false, chatState: 'ended', lastActivityAt: at(ENDED_SHOWN_FOR_MS / 60_000 + 1) })

    expect(statusesOf(input({ sessions: [justEnded] }))[0]!.state).toBe('ended')
    expect(statusesOf(input({ sessions: [longEnded] }))).toEqual([])
  })

  it('reads a terminal with a running step as working and one with none as idle', () => {
    const terminal = session({ kind: 'TERMINAL', chatState: null })
    const running = statusesOf(input({ sessions: [terminal], steps: [step(RV_231, 1, 'RUNNING')] }))[0]!
    const resting = statusesOf(input({ sessions: [terminal], steps: [step(RV_231, 1, 'OPEN')] }))[0]!

    expect([running.state, resting.state]).toEqual(['working', 'idle'])
  })

  it('puts the task that needs you first, then the one that was started last', () => {
    const waiting = session({ id: 'a' as TerminalId, taskId: RV_224, awaitingPermission: true, startedAt: at(90) })
    const older = session({ id: 'b' as TerminalId, taskId: RV_231, startedAt: at(60) })
    const newer = session({ id: 'c' as TerminalId, taskId: 'task-9' as TaskId, taskCode: 'RV-9', startedAt: at(10) })

    const codes = statusesOf(input({ sessions: [older, newer, waiting] })).map((status) => status.code)

    expect(codes).toEqual(['RV-224', 'RV-9', 'RV-231'])
  })

  it('makes one status of the sessions of a task and keeps the live one', () => {
    const ended = session({ id: 'old' as TerminalId, live: false, chatState: 'ended', startedAt: at(50), lastActivityAt: at(40) })
    const live = session({ id: 'new' as TerminalId, startedAt: at(5) })

    const statuses = statusesOf(input({ sessions: [ended, live] }))

    expect(statuses).toHaveLength(1)
    expect(statuses[0]!.session.id).toBe('new')
  })

  it('steps aside for the task whose thread is on screen and keeps the others', () => {
    const here = session()
    const other = session({ id: 'other' as TerminalId, taskId: RV_224 })

    const codes = statusesOf(input({ sessions: [here, other], shownKey: RV_231 })).map((status) => status.code)

    expect(codes).toEqual(['RV-224'])
  })

  it('gives a session on a project alone a status of its own, with no plan', () => {
    const project = session({ id: 'project-chat' as TerminalId, taskId: null, taskCode: null, taskTitle: null })

    const [status] = statusesOf(input({ sessions: [project] }))

    expect(status).toMatchObject({ key: 'project-chat', taskId: null, code: 'vega', place: null, stepStates: [] })
  })

  it('carries the plan as one state per step, drafts left out', () => {
    const steps = [step(RV_231, 1, 'DONE'), step(RV_231, 2, 'RUNNING'), step(RV_231, 3, 'DRAFT'), step(RV_231, 4, 'OPEN')]

    const [status] = statusesOf(input({ sessions: [session()], steps }))

    expect(status!.stepStates).toEqual(['DONE', 'RUNNING', 'OPEN'])
    expect(status!.place).toEqual({ stepNumber: 2, total: 3 })
  })

  it('names the provider a session took over from, only while it is new', () => {
    const steps = [
      step(RV_231, 1, 'DONE', { startsSession: true, sessionProvider: 'CLAUDE' }),
      step(RV_231, 2, 'RUNNING', { startsSession: true, sessionProvider: 'CODEX' })
    ]
    const fresh = session({ provider: 'CODEX', startedAt: at(2) })
    const old = session({ provider: 'CODEX', startedAt: at(120) })

    expect(statusesOf(input({ sessions: [fresh], steps }))[0]!.renewedFrom).toBe('CLAUDE')
    expect(statusesOf(input({ sessions: [old], steps }))[0]!.renewedFrom).toBeNull()
  })
})
