import type { PrincipleId, PrincipleSetId, PrincipleTopicId, ProjectId } from '@/model/branded'

export const PRINCIPLE_SET_NAME_MAX = 200
export const PRINCIPLE_SET_DESCRIPTION_MAX = 500
export const PRINCIPLE_TITLE_MAX = 200
export const PRINCIPLE_BODY_MAX = 20_000
export const PRINCIPLE_TOPIC_NAME_MAX = 80
export const PRINCIPLE_TOPIC_HINT_MAX = 200
export const PRINCIPLE_RECOGNITION_MAX = 2_000

/** A project that uses a shared set or principle, either by adopting the whole set or by picking from it. */
export interface PrincipleUse {
  readonly projectId: ProjectId
  readonly projectTitle: string
  readonly adoptsSet: boolean
}

export interface PrincipleTopic {
  readonly id: PrincipleTopicId
  readonly name: string
  readonly hint: string | null
  readonly position: number
}

export interface LibraryPrinciple {
  readonly id: PrincipleId
  readonly topicId: PrincipleTopicId
  readonly title: string
  readonly bodyMarkdown: string
  readonly createdAt: string
  readonly updatedAt: string
  readonly usedBy: readonly PrincipleUse[]
  readonly leftOutBy: readonly PrincipleUse[]
}

export type PlaceKind = 'general' | 'language' | 'framework' | 'own'

export interface PrincipleSet {
  readonly id: PrincipleSetId
  readonly parentId: PrincipleSetId | null
  readonly name: string
  readonly description: string | null
  readonly general: boolean
  readonly filePatterns: readonly string[]
  readonly packageNames: readonly string[]
  readonly principles: readonly LibraryPrinciple[]
  readonly usedBy: readonly PrincipleUse[]
}

export interface PrincipleLanguage {
  readonly language: PrincipleSet
  readonly frameworks: readonly PrincipleSet[]
}

export interface PrincipleRecord {
  readonly id: PrincipleId
  readonly setId: PrincipleSetId | null
  readonly projectId: ProjectId | null
  readonly topicId: PrincipleTopicId
  readonly title: string
  readonly bodyMarkdown: string
  readonly updatedAt: string
}

export interface PrincipleView {
  readonly id: PrincipleId
  readonly topicId: PrincipleTopicId
  readonly topic: string
  readonly title: string
  readonly bodyMarkdown: string
  readonly createdAt: string
  readonly updatedAt: string
}

export type PrincipleOrigin =
  | {
      readonly kind: 'SET'
      readonly id: PrincipleSetId
      readonly name: string
      readonly language: string | null
      readonly general: boolean
      readonly adopted: boolean
    }
  | { readonly kind: 'PROJECT' }

export interface PrincipleGroup {
  readonly origin: PrincipleOrigin
  readonly principles: readonly PrincipleView[]
}

export interface ProjectPrinciples {
  readonly setIds: readonly PrincipleSetId[]
  readonly principleIds: readonly PrincipleId[]
  readonly leftOutIds: readonly PrincipleId[]
  readonly groups: readonly PrincipleGroup[]
  readonly totalCharacters: number
}

export interface PrincipleSetInput {
  readonly name?: string
  readonly description?: string
  readonly parentId?: PrincipleSetId
  readonly filePatterns?: readonly string[]
  readonly packageNames?: readonly string[]
}

export interface PrincipleTopicInput {
  readonly name?: string
  readonly hint?: string
}

export interface PrincipleInput {
  readonly title?: string
  readonly bodyMarkdown?: string
  readonly topicId?: PrincipleTopicId
  readonly setId?: PrincipleSetId
}

export interface PrincipleChoiceInput {
  readonly setIds: readonly PrincipleSetId[]
  readonly principleIds: readonly PrincipleId[]
  readonly leftOutIds: readonly PrincipleId[]
}

export interface PrincipleStreamEvent {
  readonly projectId: ProjectId | null
}

export type PrincipleFileUse = 'WHOLE' | 'CHOSEN'

export type PrincipleImportState = 'NEW' | 'SAME' | 'DIFFERENT'

export interface PrincipleImportHeld {
  readonly id: PrincipleId
  readonly topic: string
  readonly bodyMarkdown: string
  readonly otherProjects: readonly string[]
}

export interface PrincipleImportEntry {
  readonly topic: string
  readonly title: string
  readonly bodyMarkdown: string
  readonly state: PrincipleImportState
  readonly leftOut: boolean
  readonly held: PrincipleImportHeld | null
}

export interface PrincipleImportSource {
  readonly language: string
  readonly framework: string | null
  readonly use: PrincipleFileUse
  readonly applyingBeyondFile: number
  readonly principles: readonly PrincipleImportEntry[]
}

export interface PrincipleImportPreview {
  readonly projectTitle: string
  readonly newLanguages: readonly string[]
  readonly newFrameworks: readonly string[]
  readonly newTopics: readonly string[]
  readonly sources: readonly PrincipleImportSource[]
  readonly own: readonly PrincipleImportEntry[]
  readonly principlesAfter: number
  readonly changesChoice: boolean
}

export interface PrincipleImportInput {
  readonly file: string
  readonly overwriteIds: readonly PrincipleId[]
}

export interface PrincipleImportResult {
  readonly added: number
  readonly rewritten: number
  readonly kept: number
  readonly principles: ProjectPrinciples
}
