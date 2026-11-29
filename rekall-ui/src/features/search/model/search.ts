import type { DocumentId, KnowledgeEntryId, ProjectId, ProjectSectionId, TaskId, TaskStepId } from '@/model/branded'

/** Which text a search term was found in: one of a task's, a knowledge page or a Where to find it entry. */
export type SearchHitKind = 'DESCRIPTION' | 'STEP' | 'WRAPUP' | 'NOTE' | 'PAGE' | 'ENTRY'

/** One place a search term was found, with the words around it. */
export interface SearchHit {
  readonly kind: SearchHitKind
  readonly projectId: ProjectId
  /** The task to open: the one the text is on, or for a note the first task it is on. */
  readonly taskId: TaskId | null
  readonly stepId: TaskStepId | null
  readonly documentId: DocumentId | null
  /** The page found, or the page the entry found sits on. */
  readonly pageId: ProjectSectionId | null
  readonly entryId: KnowledgeEntryId | null
  /** What the record is called: the task's, the step's, the note's, the page's or the entry's title. */
  readonly title: string
  /** The anchor of the task the text is on; the project's for a page or an entry. */
  readonly where: string
  readonly excerpt: string
}

export const SEARCH_HIT_LABEL: Readonly<Record<SearchHitKind, string>> = {
  DESCRIPTION: 'Description',
  STEP: 'Step',
  WRAPUP: 'Wrapup',
  NOTE: 'Note',
  PAGE: 'Page',
  ENTRY: 'Where to find it'
}

/** Below this many characters, or for a query that is only anchors, the text is not searched. */
export const SEARCH_TERM_MIN = 3

export function isTextQuery(query: string): boolean {
  const term = query.trim()
  return term.length >= SEARCH_TERM_MIN && !/\b(company|project|task):/i.test(term)
}
