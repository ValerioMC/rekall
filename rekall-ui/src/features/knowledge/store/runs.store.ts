import { defineStore } from 'pinia'
import { moveRun, moveRunChange, type ChangeMove, type RunMove } from '@/features/knowledge/api/runs.api'
import { runsOf, type RestructureRun } from '@/features/knowledge/lib/restructure-runs'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import type { KnowledgeChangeId, KnowledgeRunId, ProjectId } from '@/model/branded'

/** The restructures of the projects the console has opened: read from their changes, moved here and read again. */
export const useKnowledgeRunsStore = defineStore('knowledgeRuns', () => {
  const changes = useKnowledgeChangesStore()

  function runsFor(projectId: ProjectId): readonly RestructureRun[] {
    const listed = changes.changesOf(projectId)
    return listed ? runsOf(listed) : []
  }

  async function thenReload(projectId: ProjectId, write: () => Promise<unknown>): Promise<void> {
    try {
      await write()
    } finally {
      await changes.load(projectId)
    }
  }

  async function moveWhole(projectId: ProjectId, run: KnowledgeRunId, move: RunMove): Promise<void> {
    await thenReload(projectId, () => moveRun(run, move))
  }

  async function moveOne(projectId: ProjectId, change: KnowledgeChangeId, move: ChangeMove): Promise<void> {
    await thenReload(projectId, () => moveRunChange(change, move))
  }

  return { runsFor, moveWhole, moveOne }
})
