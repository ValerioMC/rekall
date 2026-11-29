import type { KnowledgeVersionId, ProjectConnectionId, ProjectId, TaskId } from '@/model/branded'

export interface VersionEntry {
  readonly name: string
  readonly address: string
  readonly environment: string
  readonly note: string
  readonly projectConnectionId: ProjectConnectionId | null
  readonly sourceTaskId: TaskId | null
}

export interface PageState {
  readonly subject: 'PAGE'
  readonly title: string
  readonly area: string
  readonly body: string
  readonly entries: readonly VersionEntry[]
}

export interface ComponentState {
  readonly subject: 'COMPONENT'
  readonly name: string
  readonly folder: string
  readonly summary: string
  readonly description: string
}

export interface BlueprintState {
  readonly subject: 'BLUEPRINT'
  readonly markdown: string
}

export type RecordState = PageState | ComponentState | BlueprintState

/** An earlier state of a page, a component or a blueprint, with why and when it was replaced. */
export interface KnowledgeVersion {
  readonly id: KnowledgeVersionId
  readonly projectId: ProjectId
  /** The page, component or, for a blueprint, project the state belongs to. */
  readonly recordId: string
  readonly snapshot: RecordState
  readonly reason: string
  readonly sourceTaskCodes: readonly string[]
  readonly createdAt: string
}
