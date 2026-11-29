import type { KnowledgeEntryId, ProjectConnectionId, ProjectId, ProjectSectionId, TaskId } from '@/model/branded'

/** A "Where to find it" entry: where a developer sees something one page describes. */
export interface Entry {
  readonly id: KnowledgeEntryId
  readonly projectId: ProjectId
  readonly sectionId: ProjectSectionId
  readonly name: string
  /** A URL, a command or a path; never a credential. */
  readonly address: string
  /** Empty when the entry belongs to no environment. */
  readonly environment: string
  readonly note: string
  readonly projectConnectionId: ProjectConnectionId | null
  readonly connectionLabel: string | null
  readonly sourceTaskId: TaskId | null
  readonly sourceTaskCode: string | null
  readonly position: number
}

/** What the form holds. A blank environment, note or connection clears it. */
export interface EntryInput {
  readonly sectionId: string
  readonly name: string
  readonly address: string
  readonly environment: string
  readonly note: string
  readonly projectConnectionId: string
}
