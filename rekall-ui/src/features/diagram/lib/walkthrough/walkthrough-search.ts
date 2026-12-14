import { sourcesOf } from './code-links'
import type { WalkthroughBeat } from './walkthrough-beats'
import type { CodeLinks } from '@/features/diagram/model/diagram'

/** One step that matches a search, with the field it matched and the words around the match. */
export interface SearchHit {
  readonly index: number
  readonly key: string
  readonly call: string
  readonly field: string
  readonly before: string
  readonly match: string
  readonly after: string
}

/** How many hits are shown; the reader narrows the words past it. */
export const MAX_HITS = 10
/** Characters kept each side of a match. */
const CONTEXT = 28

export function searchBeats(beats: readonly WalkthroughBeat[], links: CodeLinks, query: string): SearchHit[] {
  const needle = query.trim().toLowerCase()
  if (needle.length === 0) return []
  return beats.flatMap((beat, index) => hitOf(beat, index, links, needle)).slice(0, MAX_HITS)
}

function hitOf(beat: WalkthroughBeat, index: number, links: CodeLinks, needle: string): SearchHit[] {
  const fields: [string, string | null][] = [
    ['call', beat.message.text],
    ['explains', beat.explain],
    ['input', beat.input],
    ['output', beat.output],
    ['files', sourcesOf(links, beat).map((source) => source.file).join(' ') || null]
  ]
  for (const [field, text] of fields) {
    const at = text?.toLowerCase().indexOf(needle) ?? -1
    if (text && at >= 0) return [{ index, key: beat.key, call: beat.message.text, field, ...around(text, at, needle.length) }]
  }
  return []
}

function around(text: string, at: number, length: number): Pick<SearchHit, 'before' | 'match' | 'after'> {
  const start = Math.max(0, at - CONTEXT)
  const end = Math.min(text.length, at + length + CONTEXT)
  return {
    before: (start > 0 ? '…' : '') + text.slice(start, at),
    match: text.slice(at, at + length),
    after: text.slice(at + length, end) + (end < text.length ? '…' : '')
  }
}
