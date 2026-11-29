import type { KnowledgeChangeId, KnowledgeVersionId, ProjectId, ProjectSectionId } from '@/model/branded'

export type ChangeSubject = 'PAGE' | 'COORDINATE' | 'BLUEPRINT' | 'COMPONENT'
export type ChangeAction = 'ADD' | 'REWRITE' | 'REMOVE'
export type ChangeState = 'PENDING' | 'ACCEPTED' | 'REJECTED'

export interface PageSnapshot {
  readonly subject: 'PAGE'
  readonly title: string
  readonly area: string
  readonly body: string
}

export interface CoordinateSnapshot {
  readonly subject: 'COORDINATE'
  readonly page: string
  /** `null` while the page the entry goes on is itself a waiting add. */
  readonly pageId: ProjectSectionId | null
  readonly name: string
  readonly environment: string
  readonly address: string
  readonly note: string
  readonly connection: string | null
}

export interface ComponentSnapshot {
  readonly subject: 'COMPONENT'
  readonly name: string
  readonly folder: string
  readonly summary: string
  readonly description: string
}

export interface BlueprintSnapshot {
  readonly subject: 'BLUEPRINT'
  readonly markdown: string
}

export type KnowledgeSnapshot = PageSnapshot | CoordinateSnapshot | ComponentSnapshot | BlueprintSnapshot

/** Why a waiting entry cannot be accepted on its own: the page it goes on is not there. */
export type ChangeBlocker =
  | { readonly kind: 'PAGE_WAITING'; readonly changeId: KnowledgeChangeId; readonly page: string }
  | { readonly kind: 'PAGE_REJECTED'; readonly page: string }

/** One proposed add, rewrite or removal in a project's knowledge base. */
export interface KnowledgeChange {
  readonly id: KnowledgeChangeId
  readonly projectId: ProjectId
  readonly subject: ChangeSubject
  readonly action: ChangeAction
  /** What the record is called now, or would be for an add. */
  readonly title: string
  readonly before: KnowledgeSnapshot | null
  readonly after: KnowledgeSnapshot | null
  readonly reason: string
  readonly sourceTaskCodes: readonly string[]
  readonly state: ChangeState
  readonly updatedAt: string
  readonly decidedAt: string | null
}

export interface PendingChange extends KnowledgeChange {
  /** The record is not as it was when the change was proposed, so it cannot be accepted. */
  readonly stale: boolean
  readonly blocker: ChangeBlocker | null
}

export interface SettledChange extends KnowledgeChange {
  /** The version that brings back what an accepted removal took, while the record is still gone. */
  readonly restorableVersionId: KnowledgeVersionId | null
}

export interface KnowledgeChanges {
  readonly pending: readonly PendingChange[]
  readonly settled: readonly SettledChange[]
}

export interface PendingCount {
  readonly projectId: ProjectId
  readonly count: number
}
