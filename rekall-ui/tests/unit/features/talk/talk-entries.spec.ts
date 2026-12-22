import { describe, expect, it } from 'vitest'
import { emptyTimeline } from '@/features/chat/lib/timeline'
import type { AssistantItem, Timeline, TimelineItem, TurnFooterItem } from '@/features/chat/model/timeline'
import { answerCount, talkEntries } from '@/features/talk/lib/talk-entries'
import { toolItem } from '../chat/support'

function said(key: string, text: string): TimelineItem {
  return { kind: 'user', key, text }
}

function answer(key: string, text: string, parentToolUseId: string | null = null): AssistantItem {
  return { kind: 'assistant', key, messageId: key, text, complete: true, parentToolUseId }
}

function turnEnd(key: string): TurnFooterItem {
  return { kind: 'turn-footer', key, usage: emptyTimeline().tokens, durationMs: 1, outcome: 'completed', costUsd: null, context: null } as TurnFooterItem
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

  it('counts a turn as one answer however many messages it holds', () => {
    const timeline = timelineOf(answer('a', 'Let me look.'), answer('b', 'Done.'), turnEnd('1'), turnEnd('2'), answer('c', 'Yes.'), turnEnd('3'), answer('d', 'still'))

    expect(answerCount(timeline)).toBe(2)
  })
})
