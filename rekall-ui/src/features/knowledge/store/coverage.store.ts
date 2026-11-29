import { defineStore } from 'pinia'
import { ref } from 'vue'
import { launchChoices } from '@/common/config/session-launch'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { fetchCoverage } from '@/features/knowledge/api/coverage.api'
import type { Terminal } from '@/features/claude/model/terminal'
import type { KnowledgeCoverage } from '@/features/knowledge/model/coverage'
import type { ProjectId } from '@/model/branded'

/** How many executed tasks of a project are read into its knowledge base, and the session that reads the rest. */
export const useKnowledgeCoverageStore = defineStore('knowledgeCoverage', () => {
  const byProject = ref<Readonly<Record<string, KnowledgeCoverage>>>({})

  function coverageOf(projectId: ProjectId): KnowledgeCoverage | null {
    return byProject.value[projectId] ?? null
  }

  async function load(projectId: ProjectId): Promise<void> {
    const coverage = await fetchCoverage(projectId)
    byProject.value = { ...byProject.value, [projectId]: coverage }
  }

  function scanSessionOf(projectId: ProjectId): Terminal | null {
    return (
      useTerminalStore().terminals.find(
        (terminal) => terminal.live && terminal.mode === 'HARVEST' && terminal.projectId === projectId
      ) ?? null
    )
  }

  /** A session that reads the unread tasks and proposes what they know. */
  function scan(projectId: ProjectId): Promise<Terminal> {
    return useTerminalStore().openForProject(projectId, { ...launchChoices(), mode: 'HARVEST' })
  }

  async function applyEvent(projectId: ProjectId): Promise<void> {
    if (projectId in byProject.value) await load(projectId)
  }

  return { coverageOf, load, scanSessionOf, scan, applyEvent }
})
