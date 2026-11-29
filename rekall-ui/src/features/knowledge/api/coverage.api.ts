import { apiClient, request } from '@/api/client'
import { CoverageSchema } from '@/features/knowledge/api/schemas/coverage.schema'
import type { KnowledgeCoverage } from '@/features/knowledge/model/coverage'
import type { ProjectId } from '@/model/branded'

export async function fetchCoverage(projectId: ProjectId): Promise<KnowledgeCoverage> {
  return request(async () => CoverageSchema.parse(await apiClient(`/api/projects/${projectId}/knowledge/coverage`)))
}
