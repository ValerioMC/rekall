import { describePermission } from '@/features/chat/lib/describe-permission'
import { describeTool } from '@/features/chat/lib/describe-tool'
import type { PendingPermission, Timeline, ToolItem } from '@/features/chat/model/timeline'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { Terminal } from '@/features/claude/model/terminal'
import type { ChatThreadEntry } from '../model/thread-entry'
import { summariseActions } from './summarise-actions'

type Unstamped = ChatThreadEntry extends infer Entry ? (Entry extends unknown ? Omit<Entry, 'at'> : never) : never

/**
 * The words, approvals and folded tool work of the followed chat. The timeline carries no time per
 * item, so they are spread evenly over the session's span, in the order they happened.
 */
export function chatEntries(timeline: Timeline, session: Terminal, fallbackMs: number): ChatThreadEntry[] {
  const unstamped = unstampedEntries(timeline, session.provider)
  const span = sessionSpan(session, fallbackMs)
  return unstamped.map((entry, place) => ({ ...entry, at: new Date(timeInSpan(span, place, unstamped.length)).toISOString() }))
}

function unstampedEntries(timeline: Timeline, provider: SessionProvider): Unstamped[] {
  const entries: Unstamped[] = []
  let run: ToolItem[] = []
  const flush = (): void => {
    if (run.length > 0) entries.push(actionsOf(run))
    run = []
  }
  for (const item of timeline.items) {
    if (item.kind === 'tool' && item.parentToolUseId === null) {
      const approval = approvalOf(item, timeline.pending, provider)
      if (approval) {
        flush()
        entries.push(approval)
      } else {
        run.push(item)
      }
    } else if (item.kind === 'user' && item.text.trim()) {
      flush()
      entries.push({ type: 'words', key: `chat-${item.key}`, speaker: 'person', provider: null, text: item.text, complete: true })
    } else if (item.kind === 'assistant' && item.parentToolUseId === null && item.text.trim()) {
      flush()
      entries.push({ type: 'words', key: `chat-${item.key}`, speaker: 'model', provider, text: item.text, complete: item.complete })
    } else if (item.kind === 'turn-footer') {
      flush()
    }
  }
  flush()
  return entries
}

function approvalOf(item: ToolItem, pending: PendingPermission | null, provider: SessionProvider): Unstamped | null {
  const asked = pending !== null && pending.toolUseId === item.toolUseId
  if (!asked && item.state !== 'denied') return null
  return {
    type: 'approval',
    key: `chat-approval-${item.key}`,
    status: asked ? 'asked' : 'denied',
    request: describePermission(item.input, provider),
    command: describeTool(item.input).target
  }
}

function actionsOf(items: readonly ToolItem[]): Unstamped {
  return { type: 'actions', key: `chat-actions-${items[0]!.key}`, count: items.length, summary: summariseActions(items), items }
}

interface Span {
  readonly startMs: number
  readonly endMs: number
}

function sessionSpan(session: Terminal, fallbackMs: number): Span {
  const startMs = finiteOr(Date.parse(session.startedAt), fallbackMs)
  return { startMs, endMs: Math.max(startMs, finiteOr(Date.parse(session.lastActivityAt), startMs)) }
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback
}

function timeInSpan(span: Span, place: number, count: number): number {
  const width = span.endMs - span.startMs
  return width > count ? span.startMs + (width * (place + 1)) / (count + 1) : span.startMs + place
}
