import type { Timeline, TimelineItem } from '@/features/chat/model/timeline'
import { sessionCommandPrompt, type SessionProvider } from '@/features/claude/model/session-provider'
import { isTalkMessage, saidPassages } from '@/features/talk/lib/talk-message'
import type { SaidPassage } from '@/features/talk/model/talk'

export type TalkEntry =
  | { readonly kind: 'said'; readonly key: string; readonly passages: readonly SaidPassage[] }
  | { readonly kind: 'typed'; readonly key: string; readonly text: string }
  | { readonly kind: 'answer'; readonly key: string; readonly text: string; readonly complete: boolean }

/** The words of both sides. Tool work is left out, and so are the commands Rekall types itself. */
export function talkEntries(timeline: Timeline, provider: SessionProvider): readonly TalkEntry[] {
  return timeline.items.flatMap((item) => talkEntry(item, sessionCommandPrompt(provider, '/rk ')))
}

function talkEntry(item: TimelineItem, commandStart: string): readonly TalkEntry[] {
  if (isAnswer(item)) return [{ kind: 'answer', key: item.key, text: item.text, complete: item.complete }]
  if (item.kind !== 'user' || item.text.trim() === '' || item.text.startsWith(commandStart)) return []
  if (isTalkMessage(item.text)) return [{ kind: 'said', key: item.key, passages: saidPassages(item.text) }]
  return [{ kind: 'typed', key: item.key, text: item.text }]
}

export function answeredTurns(timeline: Timeline): readonly (readonly string[])[] {
  const turns: (readonly string[])[] = []
  let answers: readonly string[] = []
  for (const item of timeline.items) {
    if (isAnswer(item)) answers = [...answers, item.key]
    if (item.kind !== 'turn-footer') continue
    if (answers.length > 0) turns.push(answers)
    answers = []
  }
  return turns
}

export function turnWasStopped({ items }: Timeline): boolean {
  const last = items.filter(({ kind }) => kind === 'user' || kind === 'turn-footer').at(-1)
  return last?.kind === 'turn-footer' && last.outcome === 'interrupted'
}

function isAnswer(item: TimelineItem): item is Extract<TimelineItem, { kind: 'assistant' }> {
  return item.kind === 'assistant' && item.parentToolUseId === null && item.text.trim() !== ''
}
