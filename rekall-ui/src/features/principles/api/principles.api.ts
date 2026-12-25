import { apiClient, request } from '@/api/client'
import { env } from '@/common/config/env'
import {
  PrincipleImportPreviewSchema,
  PrincipleImportResultSchema,
  PrincipleRecordSchema,
  PrincipleSetListSchema,
  PrincipleSetSchema,
  PrincipleTopicListSchema,
  PrincipleTopicSchema,
  ProjectPrinciplesSchema
} from './schemas/principles.schema'
import type {
  PrincipleChoiceInput,
  PrincipleImportInput,
  PrincipleImportPreview,
  PrincipleImportResult,
  PrincipleInput,
  PrincipleRecord,
  PrincipleSet,
  PrincipleSetInput,
  PrincipleTopic,
  PrincipleTopicInput,
  ProjectPrinciples
} from '@/features/principles/model/principles'
import type { PrincipleId, PrincipleSetId, PrincipleTopicId, ProjectId } from '@/model/branded'

const IMPORT_TIMEOUT_MS = 120_000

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

export async function movePrincipleSet(id: PrincipleSetId, parentId: PrincipleSetId | null): Promise<PrincipleSet> {
  return request(async () =>
    PrincipleSetSchema.parse(await apiClient(`/api/principle-sets/${id}/parent`, { method: 'PUT', body: { parentId } }))
  )
}

export async function createPrincipleTopic(input: PrincipleTopicInput): Promise<PrincipleTopic> {
  return request(async () =>
    PrincipleTopicSchema.parse(await apiClient('/api/principle-topics', { method: 'POST', body: input }))
  )
}

export async function updatePrincipleTopic(id: PrincipleTopicId, input: PrincipleTopicInput): Promise<PrincipleTopic> {
  return request(async () =>
    PrincipleTopicSchema.parse(await apiClient(`/api/principle-topics/${id}`, { method: 'PUT', body: input }))
  )
}

export async function reorderPrincipleTopics(topicIds: readonly PrincipleTopicId[]): Promise<PrincipleTopic[]> {
  return request(async () =>
    PrincipleTopicListSchema.parse(await apiClient('/api/principle-topics/order', { method: 'PUT', body: { topicIds } }))
  )
}

export async function deletePrincipleTopic(id: PrincipleTopicId, moveTo: PrincipleTopicId): Promise<void> {
  await request(() => apiClient(`/api/principle-topics/${id}`, { method: 'DELETE', query: { moveTo } }))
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

export function principlesFileUrl(projectId: ProjectId): string {
  return `${env.VITE_API_BASE_URL}/api/projects/${projectId}/principles/file`
}

export async function previewPrincipleImport(projectId: ProjectId, file: string): Promise<PrincipleImportPreview> {
  return request(async () =>
    PrincipleImportPreviewSchema.parse(
      await apiClient(`/api/projects/${projectId}/principles/import/preview`, { method: 'POST', body: { file } })
    )
  )
}

export async function importPrinciples(projectId: ProjectId, input: PrincipleImportInput): Promise<PrincipleImportResult> {
  return request(async () =>
    PrincipleImportResultSchema.parse(
      await apiClient(`/api/projects/${projectId}/principles/import`, {
        method: 'POST',
        body: input,
        retry: 0,
        timeout: IMPORT_TIMEOUT_MS
      })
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
