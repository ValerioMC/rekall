import { apiClient, request } from '@/api/client'
import { VersionListSchema, VersionSchema } from '@/features/knowledge/api/schemas/version.schema'
import type { KnowledgeVersion } from '@/features/knowledge/model/version'
import type { KnowledgeVersionId } from '@/model/branded'

/** The kept versions of a page, a component or a project's blueprint, the latest first. */
export async function fetchVersions(recordId: string): Promise<KnowledgeVersion[]> {
  return request(async () => VersionListSchema.parse(await apiClient(`/api/knowledge/records/${recordId}/versions`)))
}

export async function restoreVersion(id: KnowledgeVersionId): Promise<KnowledgeVersion> {
  return request(async () =>
    VersionSchema.parse(await apiClient(`/api/knowledge-versions/${id}/restore`, { method: 'POST' }))
  )
}
