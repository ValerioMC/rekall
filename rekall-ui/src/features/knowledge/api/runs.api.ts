import { apiClient, request } from '@/api/client'
import type { KnowledgeChangeId, KnowledgeRunId } from '@/model/branded'

export type RunMove = 'apply' | 'reject' | 'keep' | 'revert' | 'reapply'
export type ChangeMove = 'keep' | 'revert' | 'reapply'

/** A move on every change of a restructure it applies to: apply or reject what waits, keep or revert what is applied, apply a reverted one again. */
export async function moveRun(id: KnowledgeRunId, move: RunMove): Promise<void> {
  await request(() => apiClient(`/api/knowledge-runs/${id}/${move}`, { method: 'POST' }))
}

/** A move on one change of a restructure; a revert takes the later changes on the same record with it. */
export async function moveRunChange(id: KnowledgeChangeId, move: ChangeMove): Promise<void> {
  await request(() => apiClient(`/api/knowledge-changes/${id}/${move}`, { method: 'POST' }))
}
