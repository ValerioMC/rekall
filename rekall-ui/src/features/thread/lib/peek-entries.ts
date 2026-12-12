import type { ApprovalEntry, MilestoneEntry, ThreadEntry, WordsEntry } from '../model/thread-entry'

export type PeekEntry = MilestoneEntry | WordsEntry | ApprovalEntry

export interface PeekReading {
  readonly earlier: number
  readonly shown: readonly PeekEntry[]
}

export const PEEK_ENTRY_LIMIT = 6

/** The newest lines worth a glance: milestones, words and approvals, never tool work, and how many older ones the full thread holds. */
export function peekReading(entries: readonly ThreadEntry[], limit: number = PEEK_ENTRY_LIMIT): PeekReading {
  const readable = entries.flatMap(readableEntries)
  return { earlier: Math.max(0, readable.length - limit), shown: readable.slice(-limit) }
}

function readableEntries(entry: ThreadEntry): readonly PeekEntry[] {
  if (entry.type === 'terminalStretch') return entry.milestones
  if (entry.type === 'milestone' || entry.type === 'words' || entry.type === 'approval') return [entry]
  return []
}
