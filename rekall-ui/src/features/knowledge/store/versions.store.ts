import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fetchVersions, restoreVersion } from '@/features/knowledge/api/versions.api'
import type { KnowledgeVersion } from '@/features/knowledge/model/version'
import type { ProjectId } from '@/model/branded'

interface RecordVersions {
  readonly projectId: ProjectId
  readonly versions: readonly KnowledgeVersion[]
}

/** The kept versions of the records on screen, by record, the latest first. */
export const useKnowledgeVersionsStore = defineStore('knowledgeVersions', () => {
  const byRecord = ref<Readonly<Record<string, RecordVersions>>>({})

  function versionsOf(recordId: string): readonly KnowledgeVersion[] {
    return byRecord.value[recordId]?.versions ?? []
  }

  async function load(projectId: ProjectId, recordId: string): Promise<void> {
    const versions = await fetchVersions(recordId)
    byRecord.value = { ...byRecord.value, [recordId]: { projectId, versions } }
  }

  async function restore(version: KnowledgeVersion): Promise<void> {
    await restoreVersion(version.id)
    await load(version.projectId, version.recordId)
  }

  async function applyEvent(projectId: ProjectId): Promise<void> {
    const shown = Object.entries(byRecord.value).filter(([, record]) => record.projectId === projectId)
    await Promise.all(shown.map(([recordId]) => load(projectId, recordId)))
  }

  return { versionsOf, load, restore, applyEvent }
})
