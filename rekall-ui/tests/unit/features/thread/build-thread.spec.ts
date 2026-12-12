import { describe, expect, it } from 'vitest'
import { emptyTimeline } from '@/features/chat/lib/timeline'
import type { Timeline, TimelineItem } from '@/features/chat/model/timeline'
import type { CommitReference } from '@/features/commits/model/commitReference'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { TaskStep, TaskStepState } from '@/features/steps/model/task-step'
import { buildThread, type ThreadSources } from '@/features/thread/lib/build-thread'
import { lastMilestone } from '@/features/thread/lib/last-milestone'
import { summariseActions } from '@/features/thread/lib/summarise-actions'
import type { TaskId, TaskStepId, TerminalId } from '@/model/branded'
import { chatSession, toolItem } from '../chat/support'

const TASK = 't-1' as TaskId

function day(hour: number): string {
  return `2026-12-12T${String(hour).padStart(2, '0')}:00:00Z`
}

function step(position: number, over: Partial<TaskStep> = {}): TaskStep {
  return {
    id: `s${position}` as TaskStepId,
    taskId: TASK,
    title: `Step title ${position}`,
    state: 'OPEN' as TaskStepState,
    done: false,
    position,
    startsSession: false,
    sessionProvider: null,
    runningAt: null,
    claimedAt: null,
    doneAt: null,
    passes: [],
    ...over
  } as TaskStep
}

function sources(over: Partial<ThreadSources> = {}): ThreadSources {
  return { steps: [], commits: [], decisions: [], deviations: [], wrapup: [], sessions: [], chatTimeline: null, chatSessionId: null, ...over }
}

function timelineOf(items: TimelineItem[]): Timeline {
  return { ...emptyTimeline(), items }
}

function bash(key: string, command: string): TimelineItem {
  return toolItem({ key, toolUseId: key, input: { tool: 'bash', command, description: null }, state: 'done' })
}

function edit(key: string, filePath: string): TimelineItem {
  return toolItem({ key, toolUseId: key, input: { tool: 'edit', filePath, oldString: 'a', newString: 'b', replaceAll: false }, state: 'done' })
}

describe('buildThread', () => {
  it('puts one divider naming the provider where the plan changes session', () => {
    const steps = [
      step(1, { state: 'DONE', done: true, runningAt: day(8), claimedAt: day(9), doneAt: day(10) }),
      step(2, { state: 'DONE', done: true, runningAt: day(9), claimedAt: day(10), doneAt: day(11) }),
      step(3, { state: 'DONE', done: true, runningAt: day(10), claimedAt: day(11), doneAt: day(12) }),
      step(4, { state: 'RUNNING', runningAt: day(13), startsSession: true, sessionProvider: 'CODEX' }),
      step(5)
    ]

    const dividers = buildThread(sources({ steps })).filter((entry) => entry.type === 'divider')

    expect(dividers).toHaveLength(1)
    expect(dividers[0]).toMatchObject({ ordinal: 2, provider: 'CODEX', stepNumber: 4, at: day(13) })
  })

  it('shows a step sent back, then its second pass, in the order they happened', () => {
    const steps = [
      step(1, {
        state: 'RUNNING',
        runningAt: day(12),
        claimedAt: day(9),
        passes: [{ detailMarkdown: null, sentBackAt: day(10) }]
      })
    ]

    const kinds = buildThread(sources({ steps })).flatMap((entry) => (entry.type === 'milestone' ? [entry.kind] : []))

    expect(kinds).toEqual(['stepClaimed', 'stepSentBack', 'stepStarted'])
  })

  it('names the commit subject on a claim and skips draft steps', () => {
    const steps = [step(1, { state: 'CLAIMED', claimedAt: day(9) }), step(2, { state: 'DRAFT', runningAt: day(8) })]
    const commits = [{ stepId: 's1' as TaskStepId, comment: 'feat: build it', createdAt: day(9) } as CommitReference]

    const thread = buildThread(sources({ steps, commits }))

    expect(thread).toHaveLength(1)
    expect(thread[0]).toMatchObject({ type: 'milestone', kind: 'stepClaimed', detail: 'feat: build it' })
  })

  it('has milestones only for a task with no chat', () => {
    const steps = [step(1, { state: 'RUNNING', runningAt: day(9) })]

    const types = buildThread(sources({ steps })).map((entry) => entry.type)

    expect(types).toEqual(['milestone'])
  })

  it('folds tool work into one line of plain words between the words of a turn', () => {
    const session = chatSession({ id: 'chat-1' as TerminalId, taskId: TASK, startedAt: day(9), lastActivityAt: day(11) })
    const chatTimeline = timelineOf([
      { kind: 'user', key: 'u1', text: 'go' },
      edit('t1', '/a.ts'),
      edit('t2', '/a.ts'),
      edit('t3', '/b.ts'),
      bash('t4', 'pnpm --dir ui test'),
      bash('t5', 'ls'),
      { kind: 'assistant', key: 'a1', messageId: 'm', text: 'done', complete: true, parentToolUseId: null }
    ])

    const thread = buildThread(sources({ sessions: [session], chatTimeline, chatSessionId: session.id }))

    expect(thread.map((entry) => entry.type)).toEqual(['words', 'actions', 'words'])
    expect(thread[1]).toMatchObject({ count: 5, summary: '2 files edited, 1 test run, 1 command run' })
    expect(thread.map((entry) => entry.at)).toEqual([...thread.map((entry) => entry.at)].sort())
  })

  it('keeps the model\'s provider on its words and turns a pending approval into one entry', () => {
    const session = chatSession({ id: 'chat-1' as TerminalId, taskId: TASK, provider: 'CODEX' as SessionProvider, startedAt: day(9), lastActivityAt: day(10) })
    const pending = toolItem({ key: 'k', toolUseId: 'k', input: { tool: 'bash', command: 'rm -rf build', description: null }, state: 'running' })
    const chatTimeline: Timeline = {
      ...timelineOf([{ kind: 'assistant', key: 'a1', messageId: 'm', text: 'I will clean up', complete: true, parentToolUseId: null }, pending]),
      pending: { requestId: 'r', toolUseId: 'k', name: 'Bash', input: pending.input }
    }

    const thread = buildThread(sources({ sessions: [session], chatTimeline, chatSessionId: session.id }))

    expect(thread[0]).toMatchObject({ type: 'words', speaker: 'model', provider: 'CODEX' })
    expect(thread[1]).toMatchObject({ type: 'approval', status: 'asked', command: 'rm -rf build' })
  })

  it('gathers the milestones of a terminal session into one stretch that says where the conversation was', () => {
    const steps = [
      step(1, { state: 'CLAIMED', runningAt: day(9), claimedAt: day(10) }),
      step(2, { state: 'CLAIMED', runningAt: day(11), claimedAt: day(12), startsSession: true })
    ]
    const sessions = [
      chatSession({ id: 'a' as TerminalId, taskId: TASK, kind: 'CHAT', startedAt: day(8) }),
      chatSession({ id: 'b' as TerminalId, taskId: TASK, kind: 'TERMINAL', startedAt: day(11) })
    ]

    const thread = buildThread(sources({ steps, sessions }))

    expect(thread.map((entry) => entry.type)).toEqual(['milestone', 'milestone', 'divider', 'terminalStretch'])
    const stretch = thread[3]
    expect(stretch?.type === 'terminalStretch' && stretch.milestones).toHaveLength(2)
  })
})

describe('summariseActions', () => {
  it('counts one file edited twice once, and says so in the singular', () => {
    expect(summariseActions([edit('t1', '/a.ts'), edit('t2', '/a.ts')] as never)).toBe('1 file edited')
  })
})

describe('lastMilestone', () => {
  it('skips words and tool work', () => {
    const session = chatSession({ id: 'chat-1' as TerminalId, taskId: TASK, startedAt: day(14), lastActivityAt: day(15) })
    const steps = [step(1, { state: 'RUNNING', runningAt: day(9) })]
    const chatTimeline = timelineOf([{ kind: 'user', key: 'u1', text: 'hello' }, edit('t1', '/a.ts')])

    const thread = buildThread(sources({ steps, sessions: [session], chatTimeline, chatSessionId: session.id }))

    expect(thread[thread.length - 1]?.type).toBe('actions')
    expect(lastMilestone(thread)).toMatchObject({ type: 'milestone', kind: 'stepStarted' })
  })

  it('is null when nothing worth reading happened', () => {
    expect(lastMilestone([])).toBeNull()
  })
})
