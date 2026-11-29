import { diffLines, type DiffHunkKind } from '@/common/diff/revision-diff'
import type { Entry } from '@/features/knowledge/model/entry'
import type { RecordState, VersionEntry } from '@/features/knowledge/model/version'

/** One line of a two-sided comparison; the side that does not hold it is `null`. */
export interface ComparedLine {
  readonly kind: DiffHunkKind
  readonly before: string | null
  readonly after: string | null
}

export function comparedLines(before: string, after: string): ComparedLine[] {
  return diffLines(before, after).flatMap(({ kind, lines }) =>
    lines.map((line) => ({ kind, before: kind === 'added' ? null : line, after: kind === 'removed' ? null : line }))
  )
}

/** The prose of a record, which a comparison reads line by line. */
export function proseOf(state: RecordState): string {
  if (state.subject === 'PAGE') return state.body
  if (state.subject === 'BLUEPRINT') return state.markdown
  return `${state.summary}\n\n${state.description}`
}

/** What an action, a restore or an accept, changes outside the prose: a title, a name or a folder, in words. */
export function renamesOf(now: RecordState, then: RecordState, action: 'Restoring' | 'Accepting'): string[] {
  const renamed = (what: string, from: string, to: string): string[] =>
    from === to ? [] : [`${action} changes the ${what} from ${from} to ${to}.`]
  if (now.subject === 'PAGE' && then.subject === 'PAGE') return renamed('title', now.title, then.title)
  if (now.subject === 'COMPONENT' && then.subject === 'COMPONENT') {
    return [...renamed('name', now.name, then.name), ...renamed('folder', now.folder, then.folder)]
  }
  return []
}

export interface EntryDifference {
  readonly back: readonly VersionEntry[]
  readonly gone: readonly VersionEntry[]
}

export function entryDifference(now: readonly VersionEntry[], then: readonly VersionEntry[]): EntryDifference {
  return {
    back: then.filter((entry) => !now.some((held) => sameEntry(held, entry))),
    gone: now.filter((entry) => !then.some((held) => sameEntry(held, entry)))
  }
}

export function versionEntryOf(entry: Entry): VersionEntry {
  return {
    name: entry.name,
    address: entry.address,
    environment: entry.environment,
    note: entry.note,
    projectConnectionId: entry.projectConnectionId,
    sourceTaskId: entry.sourceTaskId
  }
}

function sameEntry(a: VersionEntry, b: VersionEntry): boolean {
  return (
    a.name === b.name &&
    a.address === b.address &&
    a.environment === b.environment &&
    a.note === b.note &&
    a.projectConnectionId === b.projectConnectionId
  )
}
