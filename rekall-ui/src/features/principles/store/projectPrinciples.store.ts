import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  createProjectPrinciple,
  deletePrinciple,
  fetchProjectPrinciples,
  replaceProjectPrinciplesAdoption,
  updatePrinciple
} from '@/features/principles/api/principles.api'
import type {
  PrincipleChoiceInput,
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

  async function load(projectId: ProjectId): Promise<ProjectPrinciples> {
    const data = await fetchProjectPrinciples(projectId)
    byProject.value = { ...byProject.value, [projectId]: data }
    if (!loadedProjects.value.has(projectId)) {
      loadedProjects.value = new Set([...loadedProjects.value, projectId])
    }
    return data
  }

  async function replaceAdoption(projectId: ProjectId, input: PrincipleChoiceInput): Promise<ProjectPrinciples> {
    const updated = await replaceProjectPrinciplesAdoption(projectId, input)
    byProject.value = { ...byProject.value, [projectId]: updated }
    if (!loadedProjects.value.has(projectId)) {
      loadedProjects.value = new Set([...loadedProjects.value, projectId])
    }
    return updated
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
    createOwn,
    updateOwn,
    removeOwn,
    applyEvent
  }
})
