import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  createProjectPrinciple,
  deletePrinciple,
  fetchProjectPrinciples,
  importPrinciples,
  replaceProjectPrinciplesAdoption,
  updatePrinciple
} from '@/features/principles/api/principles.api'
import type {
  PrincipleChoiceInput,
  PrincipleImportInput,
  PrincipleImportResult,
  PrincipleInput,
  PrincipleRecord,
  ProjectPrinciples
} from '@/features/principles/model/principles'
import type { PrincipleId, ProjectId } from '@/model/branded'

const EMPTY: ProjectPrinciples = {
  setIds: [],
  principleIds: [],
  leftOutIds: [],
  groups: [],
  totalCharacters: 0
}

/** Each project's principle adoption, its own principles, and the resolved groups sessions receive. */
export const useProjectPrinciplesStore = defineStore('project-principles', () => {
  const byProject = ref<Partial<Record<ProjectId, ProjectPrinciples>>>({})
  const loadedProjects = ref<Set<ProjectId>>(new Set())

  function principlesOf(projectId: ProjectId): ProjectPrinciples {
    return byProject.value[projectId] ?? EMPTY
  }

  function isLoaded(projectId: ProjectId): boolean {
    return loadedProjects.value.has(projectId)
  }

  function countOf(projectId: ProjectId): number {
    return principlesOf(projectId).groups.reduce((sum, group) => sum + group.principles.length, 0)
  }

  function keep(projectId: ProjectId, principles: ProjectPrinciples): ProjectPrinciples {
    byProject.value = { ...byProject.value, [projectId]: principles }
    if (!loadedProjects.value.has(projectId)) {
      loadedProjects.value = new Set([...loadedProjects.value, projectId])
    }
    return principles
  }

  async function load(projectId: ProjectId): Promise<ProjectPrinciples> {
    return keep(projectId, await fetchProjectPrinciples(projectId))
  }

  async function replaceAdoption(projectId: ProjectId, input: PrincipleChoiceInput): Promise<ProjectPrinciples> {
    return keep(projectId, await replaceProjectPrinciplesAdoption(projectId, input))
  }

  async function importFile(projectId: ProjectId, input: PrincipleImportInput): Promise<PrincipleImportResult> {
    const result = await importPrinciples(projectId, input)
    keep(projectId, result.principles)
    return result
  }

  async function createOwn(projectId: ProjectId, input: PrincipleInput): Promise<PrincipleRecord> {
    const created = await createProjectPrinciple(projectId, input)
    await load(projectId)
    return created
  }

  async function updateOwn(
    projectId: ProjectId,
    id: PrincipleId,
    input: PrincipleInput
  ): Promise<PrincipleRecord> {
    const updated = await updatePrinciple(id, input)
    await load(projectId)
    return updated
  }

  async function removeOwn(projectId: ProjectId, id: PrincipleId): Promise<void> {
    await deletePrinciple(id)
    await load(projectId)
  }

  async function applyEvent(eventProjectId: ProjectId | null, currentProjectId: ProjectId): Promise<void> {
    if (eventProjectId !== null && eventProjectId !== currentProjectId) return
    await load(currentProjectId)
  }

  return {
    byProject,
    principlesOf,
    isLoaded,
    countOf,
    load,
    replaceAdoption,
    importFile,
    createOwn,
    updateOwn,
    removeOwn,
    applyEvent
  }
})
