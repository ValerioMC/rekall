import type { Entry } from '@/features/knowledge/model/entry'
import type { ProjectSectionId } from '@/model/branded'

/** The entries whose name, address, note, environment or page title holds the query, ignoring case. */
export function entriesMatching(entries: readonly Entry[], pageTitles: ReadonlyMap<ProjectSectionId, string>, query: string): Entry[] {
  const wanted = query.trim().toLowerCase()
  if (wanted === '') return [...entries]
  return entries.filter((entry) =>
    [entry.name, entry.address, entry.note, entry.environment, pageTitles.get(entry.sectionId) ?? ''].some((text) =>
      text.toLowerCase().includes(wanted)
    )
  )
}
