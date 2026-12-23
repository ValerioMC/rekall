import type { PrincipleId, PrincipleSetId, ProjectId } from '@/model/branded'

export const PRINCIPLE_SET_NAME_MAX = 200
export const PRINCIPLE_SET_DESCRIPTION_MAX = 500
export const PRINCIPLE_TITLE_MAX = 200
export const PRINCIPLE_BODY_MAX = 20_000

/** A project that uses a shared set or principle, either by adopting the whole set or by picking from it. */
export interface PrincipleUse {
  readonly projectId: ProjectId
  readonly projectTitle: string
  readonly adoptsSet: boolean
}

export interface LibraryPrinciple {
  readonly id: PrincipleId
  readonly title: string
  readonly bodyMarkdown: string
  readonly updatedAt: string
  readonly usedBy: readonly PrincipleUse[]
}

export interface PrincipleSet {
  readonly id: PrincipleSetId
  readonly name: string
  readonly description: string | null
  readonly principles: readonly LibraryPrinciple[]
  readonly usedBy: readonly PrincipleUse[]
}

export interface PrincipleRecord {
  readonly id: PrincipleId
  readonly setId: PrincipleSetId | null
  readonly projectId: ProjectId | null
  readonly title: string
  readonly bodyMarkdown: string
  readonly updatedAt: string
}

export interface PrincipleView {
  readonly id: PrincipleId
  readonly title: string
  readonly bodyMarkdown: string
}

export type PrincipleOrigin =
  | { readonly kind: 'SET'; readonly id: PrincipleSetId; readonly name: string; readonly adopted: boolean }
  | { readonly kind: 'PROJECT' }

export interface PrincipleGroup {
  readonly origin: PrincipleOrigin
  readonly principles: readonly PrincipleView[]
}

export interface ProjectPrinciples {
  readonly setIds: readonly PrincipleSetId[]
  readonly principleIds: readonly PrincipleId[]
  readonly groups: readonly PrincipleGroup[]
  readonly totalCharacters: number
}

export interface PrincipleSetInput {
  readonly name?: string
  readonly description?: string
}

export interface PrincipleInput {
  readonly title?: string
  readonly bodyMarkdown?: string
}

export interface PrincipleChoiceInput {
  readonly setIds: readonly PrincipleSetId[]
  readonly principleIds: readonly PrincipleId[]
}

export interface PrincipleStreamEvent {
  readonly projectId: ProjectId | null
}
