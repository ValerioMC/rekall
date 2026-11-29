import { apiClient, request } from '@/api/client'
import { ChangeSchema, ChangesSchema, PendingCountListSchema } from '@/features/knowledge/api/schemas/change.schema'
import type { KnowledgeChanges, PendingCount } from '@/features/knowledge/model/change'
import type { KnowledgeChangeId, ProjectId } from '@/model/branded'

export type ChangeDecision = 'accept' | 'reject'

/** A project's waiting changes, oldest first, and its decided ones, latest first. */
export async function fetchChanges(projectId: ProjectId): Promise<KnowledgeChanges> {
  return request(async () => ChangesSchema.parse(await apiClient(`/api/projects/${projectId}/knowledge/changes`)))
}

export async function fetchPendingCounts(): Promise<PendingCount[]> {
  return request(async () => PendingCountListSchema.parse(await apiClient('/api/knowledge/pending-counts')))
}

export async function decideChange(id: KnowledgeChangeId, decision: ChangeDecision): Promise<void> {
  await request(async () => ChangeSchema.parse(await apiClient(`/api/knowledge-changes/${id}/${decision}`, { method: 'POST' })))
}

/** Every waiting change of the project at once: all are applied, or none. */
export async function decideAllChanges(projectId: ProjectId, decision: ChangeDecision): Promise<void> {
  await request(() => apiClient(`/api/projects/${projectId}/knowledge/changes/${decision}-all`, { method: 'POST' }))
}
