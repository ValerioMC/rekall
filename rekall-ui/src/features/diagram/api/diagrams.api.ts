import { apiClient, request } from '../../../api/client'
import {
  DiagramDriftSchema,
  DiagramDriftSummaryListSchema,
  DiagramSchema,
  DiagramSummaryListSchema,
  SourceExcerptSchema
} from './schemas/diagram.schema'
import type { Diagram, DiagramDraft, DiagramDrift, DiagramDriftSummary, DiagramSummary, SourceExcerpt, SourceLocation } from '@/features/diagram/model/diagram'
import type { DiagramId, ProjectId } from '@/model/branded'

export async function fetchDiagrams(): Promise<DiagramSummary[]> {
  return request(async () => DiagramSummaryListSchema.parse(await apiClient('/api/diagrams')))
}

export async function fetchDiagram(id: DiagramId): Promise<Diagram> {
  return request(async () => DiagramSchema.parse(await apiClient(`/api/diagrams/${id}`)))
}

export async function createDiagram(draft: DiagramDraft): Promise<Diagram> {
  return request(async () =>
    DiagramSchema.parse(await apiClient('/api/diagrams', { method: 'POST', body: draft }))
  )
}

export async function deleteDiagram(id: DiagramId): Promise<void> {
  await request(() => apiClient(`/api/diagrams/${id}`, { method: 'DELETE' }))
}

export async function fetchSourceExcerpt(id: DiagramId, source: SourceLocation): Promise<SourceExcerpt> {
  const query: Record<string, string> = { file: source.file }
  if (source.startLine !== null) query.start = String(source.startLine)
  if (source.endLine !== null) query.end = String(source.endLine)
  return request(async () =>
    SourceExcerptSchema.parse(await apiClient(`/api/diagrams/${id}/source`, { query }))
  )
}

export async function fetchSourceFile(id: DiagramId, file: string): Promise<SourceExcerpt> {
  return request(async () =>
    SourceExcerptSchema.parse(await apiClient(`/api/diagrams/${id}/source`, { query: { file, whole: 'true' } }))
  )
}

export async function fetchDiagramDrift(id: DiagramId): Promise<DiagramDrift> {
  return request(async () => DiagramDriftSchema.parse(await apiClient(`/api/diagrams/${id}/drift`)))
}

/** Every diagram's drift, or one project's. */
export async function fetchDiagramDriftSummaries(projectId: ProjectId | null): Promise<DiagramDriftSummary[]> {
  const query = projectId === null ? undefined : { projectId }
  return request(async () => DiagramDriftSummaryListSchema.parse(await apiClient('/api/diagrams/drift', { query })))
}

/** Moves every shifted link to its new lines; refused with 409 when a link needs more than that or the cited files are uncommitted. */
export async function relinkDiagram(id: DiagramId): Promise<Diagram> {
  return request(async () => DiagramSchema.parse(await apiClient(`/api/diagrams/${id}/relink`, { method: 'POST' })))
}
