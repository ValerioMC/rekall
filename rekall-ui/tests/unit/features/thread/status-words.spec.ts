import { describe, expect, it } from 'vitest'
import type { ApprovalEntry, MilestoneEntry } from '@/features/thread/model/thread-entry'
import type { TaskStatus } from '@/features/thread/lib/status-of-task'
import { countWord, lastLine, placeWord, segmentLabel, shortStateWord } from '@/features/thread/lib/status-words'
import type { TaskId } from '@/model/branded'
import { chatSession } from '../chat/support'

const NOW = Date.parse('2026-12-12T12:00:00Z')

function status(over: Partial<TaskStatus> = {}): TaskStatus {
  return {
    key: 't-1',
    taskId: 't-1' as TaskId,
    session: chatSession({ provider: 'CODEX', taskTitle: 'Keep the note', lastActivityAt: new Date(NOW - 9 * 60_000).toISOString() }),
    state: 'working',
    action: null,
    code: 'RV-231',
    place: { stepNumber: 5, total: 6 },
    stepStates: [],
    renewedFrom: null,
    ...over
  }
}

function milestone(over: Partial<MilestoneEntry> = {}): MilestoneEntry {
  return { type: 'milestone', key: 'm', at: '', kind: 'stepStarted', stepNumber: 5, pass: 1, title: 'Cover send-back with a test', detail: null, ...over }
}

describe('lastLine', () => {
  it('reads the newest milestone in the words of the thread', () => {
    expect(lastLine(status(), milestone(), NOW)).toBe('Step 5 started: Cover send-back with a test')
  })

  it('reads a claim as its commit subject', () => {
    const claimed = milestone({ kind: 'stepClaimed', detail: 'feat: take the note in the dialog' })

    expect(lastLine(status({ state: 'review' }), claimed, NOW)).toBe('feat: take the note in the dialog')
  })

  it('reads a waiting approval as the command it asks to run', () => {
    const approval: ApprovalEntry = { type: 'approval', key: 'a', at: '', status: 'asked', request: 'Codex wants to run a shell command', command: 'cargo test' }

    expect(lastLine(status({ state: 'waiting', action: 'approve' }), approval, NOW)).toBe('Codex wants to run a shell command: cargo test')
  })

  it('says how long a stuck session has been silent', () => {
    expect(lastLine(status({ state: 'stuck' }), milestone(), NOW)).toBe('No output for 9 minutes')
  })

  it('says a new session took over from another provider', () => {
    expect(lastLine(status({ renewedFrom: 'CLAUDE' }), milestone(), NOW)).toBe('Session opened on Codex, step 5, after Claude Code')
  })

  it('falls back to the task title when the thread has nothing yet', () => {
    expect(lastLine(status(), null, NOW)).toBe('Keep the note')
  })
})

describe('placeWord', () => {
  it('names the step, and nothing for work with no checklist', () => {
    expect([placeWord(status()), placeWord(status({ place: null }))]).toEqual(['Step 5 of 6', null])
  })
})

describe('the words of the dock row', () => {
  it('says the state in one short word, and the step as a count', () => {
    expect([shortStateWord(status({ state: 'waiting' })), shortStateWord(status({ state: 'ended' })), countWord(status()), countWord(status({ place: null }))]).toEqual([
      'Approve',
      'Ended',
      '5/6',
      null
    ])
  })

  it('names a piece by its task, its state in full and its step', () => {
    expect(segmentLabel(status({ state: 'review' }))).toBe('RV-231: Waiting for your review, step 5 of 6')
    expect(segmentLabel(status({ place: null }))).toBe('RV-231: Working')
  })
})
