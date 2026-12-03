import { describe, expect, it } from 'vitest'
import { groupBySession, nextSessionProvider, opensSession, sessionNote, sessionStanding, visibleSessions } from '@/features/steps/lib/step-sessions'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { TaskStep, TaskStepState } from '@/features/steps/model/task-step'
import type { TaskId, TaskStepId } from '@/model/branded'

function step(
  id: string,
  startsSession: boolean,
  state: TaskStepState = 'OPEN',
  sessionProvider: SessionProvider | null = null
): TaskStep {
  return { id: id as TaskStepId, taskId: 't' as TaskId, startsSession, state, done: state === 'DONE', sessionProvider } as TaskStep
}

describe('groupBySession', () => {
  it('keeps a checklist with no new session in one group', () => {
    const groups = groupBySession([step('a', false), step('b', false)])

    expect(groups).toHaveLength(1)
    expect(groups[0]!.steps.map((member) => member.id)).toEqual(['a', 'b'])
  })

  it('cuts the list at every step that starts a session and numbers the groups from one', () => {
    const groups = groupBySession([step('a', false), step('b', false), step('c', true), step('d', false), step('e', true)])

    expect(groups.map((group) => [group.number, group.steps.map((member) => member.id)])).toEqual([
      [1, ['a', 'b']],
      [2, ['c', 'd']],
      [3, ['e']]
    ])
  })

  it('lets the first step open the first session whatever it says', () => {
    const groups = groupBySession([step('a', true), step('b', false)])

    expect(groups).toHaveLength(1)
    expect(opensSession([step('a', true)], 0)).toBe(false)
  })

  it('reads the provider and the opener of each session off the step that opens it', () => {
    const groups = groupBySession([
      step('a', true, 'OPEN', 'CODEX'),
      step('b', false),
      step('c', true, 'OPEN', 'CLAUDE'),
      step('d', false)
    ])

    expect(groups.map((group) => [group.openerId, group.provider])).toEqual([
      ['a', 'CODEX'],
      ['c', 'CLAUDE']
    ])
  })

  it('has no provider for a session whose opener stores none', () => {
    expect(groupBySession([step('a', true)])[0]!.provider).toBeNull()
  })

  it('calls a session started once any of its steps is no longer open, and keeps that when the done ones are hidden', () => {
    const groups = groupBySession([step('a', true, 'DONE'), step('b', false), step('c', true), step('d', false)])

    expect(groups.map((group) => group.started)).toEqual([true, false])
    expect(visibleSessions(groups, true)[0]).toMatchObject({ openerId: 'a', started: true })
  })

  it('has no groups for no steps', () => {
    expect(groupBySession([])).toEqual([])
  })
})

describe('sessionStanding and sessionNote', () => {
  it('calls a session accepted once every step is done, and says how many it held', () => {
    const steps = [step('a', false, 'DONE'), step('b', false, 'DONE')]

    expect(sessionStanding(steps)).toBe('accepted')
    expect(sessionNote(steps)).toBe('Accepted · 2 steps')
  })

  it('calls a session with a step running working, whatever else is claimed in it', () => {
    const steps = [step('a', false, 'CLAIMED'), step('b', false, 'CLAIMED'), step('c', false, 'RUNNING')]

    expect(sessionStanding(steps)).toBe('working')
    expect(sessionNote(steps)).toBe('Working now · 2 of 3 claimed')
  })

  it('calls a session waiting when claims are what is left of it', () => {
    const steps = [step('a', false, 'DONE'), step('b', false, 'CLAIMED')]

    expect(sessionStanding(steps)).toBe('waiting')
    expect(sessionNote(steps)).toBe('Waiting for you · 1 claimed')
  })

  it('calls a session with nothing started not started', () => {
    expect(sessionStanding([step('a', false)])).toBe('idle')
    expect(sessionNote([step('a', false)])).toBe('Not started · 1 step')
  })
})

describe('visibleSessions', () => {
  const sessions = groupBySession([step('a', false, 'DONE'), step('b', true, 'DONE'), step('c', false)])

  it('shows every session while the done steps are shown', () => {
    expect(visibleSessions(sessions, false)).toHaveLength(2)
  })

  it('drops the done steps and the sessions they leave empty, keeping the numbers the plan gave', () => {
    const shown = visibleSessions(sessions, true)

    expect(shown.map((session) => [session.number, session.steps.map((member) => member.id)])).toEqual([[2, ['c']]])
  })
})

describe('nextSessionProvider', () => {
  it('gives the provider of the session that holds the first open step', () => {
    const steps = [
      step('a', true, 'DONE', 'CODEX'),
      step('b', false, 'DONE'),
      step('c', true, 'OPEN', 'CLAUDE'),
      step('d', false)
    ]

    expect(nextSessionProvider(steps)).toBe('CLAUDE')
  })

  it('says none when no provider is stored, or when no step is open', () => {
    expect(nextSessionProvider([step('a', true), step('b', false)])).toBeNull()
    expect(nextSessionProvider([step('a', true, 'DONE', 'CODEX')])).toBeNull()
    expect(nextSessionProvider([])).toBeNull()
  })
})
