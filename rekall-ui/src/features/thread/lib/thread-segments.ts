import type { DividerEntry, ThreadEntry } from '../model/thread-entry'

/** The thread cut at each divider: what one session left, with whether its words are still here. */
export interface ThreadSegment {
  readonly key: string
  readonly divider: DividerEntry | null
  readonly entries: readonly ThreadEntry[]
  /** The session ended and nothing of its conversation is left, only Rekall's records. */
  readonly wordsGone: boolean
}

/** Cuts the thread into sessions; the last one is the live one when `liveChat` says a chat is running. */
export function threadSegments(entries: readonly ThreadEntry[], liveChat: boolean): ThreadSegment[] {
  const cut: { divider: DividerEntry | null; entries: ThreadEntry[] }[] = [{ divider: null, entries: [] }]
  for (const entry of entries) {
    if (entry.type === 'divider') cut.push({ divider: entry, entries: [] })
    else cut[cut.length - 1]!.entries.push(entry)
  }
  return cut
    .filter((segment) => segment.divider !== null || segment.entries.length > 0)
    .map((segment, place, all) => ({
      key: segment.divider?.key ?? 'first-session',
      divider: segment.divider,
      entries: segment.entries,
      wordsGone: wordsAreGone(segment, liveChat && place === all.length - 1)
    }))
}

function wordsAreGone(segment: { divider: DividerEntry | null; entries: readonly ThreadEntry[] }, isLiveChat: boolean): boolean {
  if (isLiveChat || segment.divider?.kind === 'TERMINAL' || segment.entries.length === 0) return false
  return !segment.entries.some((entry) => entry.type === 'words' || entry.type === 'actions' || entry.type === 'approval' || entry.type === 'terminalStretch')
}
