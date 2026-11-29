import { apiClient, request } from '@/api/client'
import { EntryListSchema, EntrySchema } from '@/features/knowledge/api/schemas/entry.schema'
import type { Entry, EntryInput } from '@/features/knowledge/model/entry'
import type { KnowledgeEntryId, ProjectId } from '@/model/branded'

export async function fetchEntries(projectId: ProjectId): Promise<Entry[]> {
  return request(async () => EntryListSchema.parse(await apiClient(`/api/projects/${projectId}/coordinates`)))
}

export async function createEntry(projectId: ProjectId, input: EntryInput): Promise<Entry> {
  return request(async () =>
    EntrySchema.parse(await apiClient(`/api/projects/${projectId}/coordinates`, { method: 'POST', body: input }))
  )
}

export async function updateEntry(id: KnowledgeEntryId, input: EntryInput): Promise<Entry> {
  return request(async () => EntrySchema.parse(await apiClient(`/api/coordinates/${id}`, { method: 'PUT', body: input })))
}

export async function deleteEntry(id: KnowledgeEntryId): Promise<void> {
  await request(() => apiClient(`/api/coordinates/${id}`, { method: 'DELETE' }))
}
