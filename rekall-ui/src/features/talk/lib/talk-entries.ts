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

/** How many turns ended with something said to the person. */
export function answerCount(timeline: Timeline): number {
  let count = 0
  let spoke = false
  for (const item of timeline.items) {
    if (isAnswer(item)) spoke = true
    if (item.kind !== 'turn-footer') continue
    count += Number(spoke)
    spoke = false
  }
  return count
}

function isAnswer(item: TimelineItem): item is Extract<TimelineItem, { kind: 'assistant' }> {
  return item.kind === 'assistant' && item.parentToolUseId === null && item.text.trim() !== ''
}
