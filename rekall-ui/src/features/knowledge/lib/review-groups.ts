import type { Project } from '@/features/catalog/model/catalog'
import { verbOf } from '@/features/knowledge/lib/change-words'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import type { PendingChange } from '@/features/knowledge/model/change'
import type { ProjectId } from '@/model/branded'

/** One project card on `/review/knowledge`, pairing catalog metadata with its pending knowledge changes. */
export interface KnowledgeReviewGroupItem {
  readonly projectId: ProjectId
  readonly projectTitle: string
  readonly companyName: string
  readonly count: number
  readonly pending: readonly PendingChange[]
  readonly sourceTaskCodes: readonly string[]
  readonly staleCount: number
  readonly restructureCount: number
  readonly path: string
}

export function buildKnowledgeReviewGroup(
  projectId: ProjectId,
  project: Pick<Project, 'title' | 'companyName'> | undefined,
  count: number,
  pending: readonly PendingChange[]
): KnowledgeReviewGroupItem {
  return {
    projectId,
    projectTitle: project?.title ?? '',
    companyName: project?.companyName ?? '',
    count,
    pending,
    sourceTaskCodes: [...new Set(pending.flatMap((change) => change.sourceTaskCodes))],
    staleCount: pending.filter((change) => change.stale).length,
    restructureCount: pending.filter((change) => change.runId !== null).length,
    path: knowledgePath(projectId, { view: 'changes', changeId: null })
  }
}

/** Case-insensitive substring filter over company, project, source task codes and pending change verbs, titles or reasons. */
export function filterKnowledgeReviewGroups(
  groups: readonly KnowledgeReviewGroupItem[],
  query: string
): readonly KnowledgeReviewGroupItem[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return groups
  return groups.filter((group) => matchesGroup(group, normalized))
}

function matchesGroup(group: KnowledgeReviewGroupItem, query: string): boolean {
  if (group.companyName.toLowerCase().includes(query)) return true
  if (group.projectTitle.toLowerCase().includes(query)) return true
  if (group.sourceTaskCodes.some((code) => code.toLowerCase().includes(query))) return true
  return group.pending.some(
    (change) => [change.title, change.reason, verbOf(change)].some((value) => value.toLowerCase().includes(query))
  )
}
