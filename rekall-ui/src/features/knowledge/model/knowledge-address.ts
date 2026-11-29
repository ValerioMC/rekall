import type { KnowledgeChangeId, ProjectComponentId, ProjectSectionId } from '@/model/branded'

/** What the Knowledge tab shows. `first` is the tab with nothing picked: its first page. */
export type KnowledgeAddress =
  | { readonly view: 'first' }
  | { readonly view: 'places' }
  | { readonly view: 'changes'; readonly changeId: KnowledgeChangeId | null }
  | { readonly view: 'page'; readonly pageId: ProjectSectionId; readonly history: boolean }
  | { readonly view: 'component'; readonly componentId: ProjectComponentId; readonly history: boolean }
