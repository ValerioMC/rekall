import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { decideAllChanges, decideChange, fetchChanges, fetchPendingCounts, type ChangeDecision } from '@/features/knowledge/api/changes.api'
import { restoreVersion } from '@/features/knowledge/api/versions.api'
import type { KnowledgeChange, KnowledgeChanges } from '@/features/knowledge/model/change'
import { asProjectId, type KnowledgeVersionId, type ProjectId } from '@/model/branded'

/**
 * The changes proposed to the projects' knowledge bases: how many wait on each project, and the
 * lists of the projects the console has opened, read again after every decision and refusal.
 */
export const useKnowledgeChangesStore = defineStore('knowledgeChanges', () => {
  const counts = ref<Readonly<Record<string, number>>>({})
  const countsLoaded = ref(false)
  const byProject = ref<Readonly<Record<string, KnowledgeChanges>>>({})

  const waitingProjects = computed<ProjectId[]>(() =>
    Object.entries(counts.value)
      .filter(([, count]) => count > 0)
      .map(([projectId]) => asProjectId(projectId))
  )
  const total = computed(() => Object.values(counts.value).reduce((sum, count) => sum + count, 0))

  function pendingCountOf(projectId: ProjectId): number {
    return counts.value[projectId] ?? 0
  }

  function changesOf(projectId: ProjectId): KnowledgeChanges | null {
    return byProject.value[projectId] ?? null
  }

  async function loadCounts(): Promise<void> {
    const rows = await fetchPendingCounts()
    counts.value = Object.fromEntries(rows.map((row) => [row.projectId, row.count]))
    countsLoaded.value = true
  }

  async function load(projectId: ProjectId): Promise<void> {
    const changes = await fetchChanges(projectId)
    byProject.value = { ...byProject.value, [projectId]: changes }
    counts.value = { ...counts.value, [projectId]: changes.pending.length }
  }

  /** Reads a project's list again, when it was opened. */
  async function refresh(projectId: ProjectId): Promise<void> {
    if (projectId in byProject.value) await load(projectId)
  }

  async function thenReload(projectId: ProjectId, write: () => Promise<unknown>): Promise<void> {
    try {
      await write()
    } finally {
      await load(projectId)
    }
  }

  async function decide(change: KnowledgeChange, decision: ChangeDecision): Promise<void> {
    await thenReload(change.projectId, () => decideChange(change.id, decision))
  }

  async function decideAll(projectId: ProjectId, decision: ChangeDecision): Promise<void> {
    await thenReload(projectId, () => decideAllChanges(projectId, decision))
  }

  /** Brings back what an accepted removal took. */
  async function restore(projectId: ProjectId, versionId: KnowledgeVersionId): Promise<void> {
    await thenReload(projectId, () => restoreVersion(versionId))
  }

  return { total, countsLoaded, waitingProjects, pendingCountOf, changesOf, loadCounts, load, refresh, decide, decideAll, restore }
})
