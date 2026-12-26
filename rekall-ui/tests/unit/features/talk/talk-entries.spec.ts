import { describe, expect, it } from 'vitest'
import { emptyTimeline } from '@/features/chat/lib/timeline'
import type { TurnOutcome } from '@/features/chat/model/chat-event'
import type { AssistantItem, Timeline, TimelineItem, TurnFooterItem } from '@/features/chat/model/timeline'
import { answeredTurns, talkEntries, turnWasStopped } from '@/features/talk/lib/talk-entries'
import { toolItem } from '../chat/support'

function said(key: string, text: string): TimelineItem {
  return { kind: 'user', key, text }
}

function answer(key: string, text: string, parentToolUseId: string | null = null): AssistantItem {
  return { kind: 'assistant', key, messageId: key, text, complete: true, parentToolUseId }
}

function turnEnd(key: string, outcome: TurnOutcome = 'completed'): TurnFooterItem {
  return { kind: 'turn-footer', key, usage: emptyTimeline().tokens, durationMs: 1, outcome, costUsd: null, context: null }
}

function timelineOf(...items: TimelineItem[]): Timeline {
  return { ...emptyTimeline(), items }
}

const TALK = '[Talk]\n\nAt: Review\nAddress: /review\nSaid: Here.'

describe('what the talk panel shows of a chat', () => {
  it('keeps the words of both sides and drops tools, subagents and the commands Rekall typed', () => {
    const timeline = timelineOf(
      said('command', '/rk task:RV-340 discuss'),
      toolItem({ input: { tool: 'bash', command: 'ls', description: null } }),
      answer('sub', 'from a subagent', 'u1'),
      said('talk', TALK),
      said('typed', 'and one more thing'),
      answer('reply', 'I would shorten it.')
    )

    expect(talkEntries(timeline, 'CLAUDE').map(({ kind, key }) => [kind, key])).toEqual([
      ['said', 'talk'],
      ['typed', 'typed'],
      ['answer', 'reply']
    ])
  })

  it('lists the answers of each turn that ended with something said', () => {
    const timeline = timelineOf(answer('a', 'Let me look.'), answer('b', 'Done.'), turnEnd('1'), turnEnd('2'), answer('c', 'Yes.'), turnEnd('3'), answer('d', 'still'))

    expect(answeredTurns(timeline)).toEqual([['a', 'b'], ['c']])
  })

  it('knows a turn that was stopped, until the next message', () => {
    const stopped = [said('1', 'go'), answer('a', 'Let me'), turnEnd('2', 'interrupted')]

    expect(turnWasStopped(timelineOf(...stopped))).toBe(true)
    expect(turnWasStopped(timelineOf(...stopped, said('3', 'again')))).toBe(false)
    expect(turnWasStopped(timelineOf(said('1', 'go'), answer('a', 'Done.'), turnEnd('2')))).toBe(false)
  })
})
