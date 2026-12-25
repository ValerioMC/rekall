import { apiClient, request } from '@/api/client'
import {
  PrincipleRecordSchema,
  PrincipleSetListSchema,
  PrincipleSetSchema,
  PrincipleTopicListSchema,
  ProjectPrinciplesSchema
} from './schemas/principles.schema'
import type {
  PrincipleChoiceInput,
  PrincipleInput,
  PrincipleRecord,
  PrincipleSet,
  PrincipleSetInput,
  PrincipleTopic,
  ProjectPrinciples
} from '@/features/principles/model/principles'
import type { PrincipleId, PrincipleSetId, ProjectId } from '@/model/branded'

export async function fetchPrincipleSets(): Promise<PrincipleSet[]> {
  return request(async () => PrincipleSetListSchema.parse(await apiClient('/api/principle-sets')))
}

export async function fetchPrincipleTopics(): Promise<PrincipleTopic[]> {
  return request(async () => PrincipleTopicListSchema.parse(await apiClient('/api/principle-topics')))
}

export async function createPrincipleSet(input: PrincipleSetInput): Promise<PrincipleSet> {
  return request(async () =>
    PrincipleSetSchema.parse(await apiClient('/api/principle-sets', { method: 'POST', body: input }))
  )
}

export async function updatePrincipleSet(id: PrincipleSetId, input: PrincipleSetInput): Promise<PrincipleSet> {
  return request(async () =>
    PrincipleSetSchema.parse(await apiClient(`/api/principle-sets/${id}`, { method: 'PUT', body: input }))
  )
}

export async function deletePrincipleSet(id: PrincipleSetId): Promise<void> {
  await request(() => apiClient(`/api/principle-sets/${id}`, { method: 'DELETE' }))
}

export async function createSetPrinciple(setId: PrincipleSetId, input: PrincipleInput): Promise<PrincipleRecord> {
  return request(async () =>
    PrincipleRecordSchema.parse(
      await apiClient(`/api/principle-sets/${setId}/principles`, { method: 'POST', body: input })
    )
  )
}

export async function fetchProjectPrinciples(projectId: ProjectId): Promise<ProjectPrinciples> {
  return request(async () =>
    ProjectPrinciplesSchema.parse(await apiClient(`/api/projects/${projectId}/principles`))
  )
}

export async function createProjectPrinciple(
  projectId: ProjectId,
  input: PrincipleInput
): Promise<PrincipleRecord> {
  return request(async () =>
    PrincipleRecordSchema.parse(
      await apiClient(`/api/projects/${projectId}/principles`, { method: 'POST', body: input })
    )
  )
}

export async function replaceProjectPrinciplesAdoption(
  projectId: ProjectId,
  input: PrincipleChoiceInput
): Promise<ProjectPrinciples> {
  return request(async () =>
    ProjectPrinciplesSchema.parse(
      await apiClient(`/api/projects/${projectId}/principles/adoption`, { method: 'PUT', body: input })
    )
  )
}

export async function updatePrinciple(id: PrincipleId, input: PrincipleInput): Promise<PrincipleRecord> {
  return request(async () =>
    PrincipleRecordSchema.parse(await apiClient(`/api/principles/${id}`, { method: 'PUT', body: input }))
  )
}

export async function deletePrinciple(id: PrincipleId): Promise<void> {
  await request(() => apiClient(`/api/principles/${id}`, { method: 'DELETE' }))
}
