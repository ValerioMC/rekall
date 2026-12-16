import { apiClient, request } from '@/api/client'
import { PreviewSessionListSchema, PreviewSessionSchema } from '@/features/preview/api/schemas/preview.schema'
import type { PreviewSession } from '@/features/preview/model/preview'
import type { TaskId } from '@/model/branded'

export async function fetchPreviews(): Promise<PreviewSession[]> {
  return request(async () => PreviewSessionListSchema.parse(await apiClient('/api/previews')))
}

export async function fetchTaskPreview(taskId: TaskId): Promise<PreviewSession | null> {
  return request(async () =>
    PreviewSessionSchema.nullable().parse(await apiClient(`/api/tasks/${taskId}/preview`))
  )
}

export async function startTaskPreview(taskId: TaskId, targetUrl: string): Promise<PreviewSession> {
  return request(async () =>
    PreviewSessionSchema.parse(
      await apiClient(`/api/tasks/${taskId}/preview`, {
        method: 'POST',
        body: { targetUrl }
      })
    )
  )
}

export async function stopTaskPreview(taskId: TaskId): Promise<void> {
  await request(() => apiClient(`/api/tasks/${taskId}/preview`, { method: 'DELETE' }))
}
