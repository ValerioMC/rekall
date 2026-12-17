import { apiClient, request } from '@/api/client'
import { PreviewSessionListSchema } from '@/features/preview/api/schemas/preview.schema'
import type { PreviewSession } from '@/features/preview/model/preview'
import type { TaskId } from '@/model/branded'

export async function fetchPreviews(): Promise<PreviewSession[]> {
  return request(async () => PreviewSessionListSchema.parse(await apiClient('/api/previews')))
}

export async function stopTaskPreview(taskId: TaskId): Promise<void> {
  await request(() => apiClient(`/api/tasks/${taskId}/preview`, { method: 'DELETE' }))
}
