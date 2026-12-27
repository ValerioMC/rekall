import { apiClient, request } from '../../../api/client'
import { TaskStepListSchema, TaskStepSchema } from '../../catalog/api/schemas/catalog.schema'
import type { ClaimDecision } from '@/features/review/model/claim-decision'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskId, TaskStepId } from '@/model/branded'

export interface TaskStepPatch {
  title?: string
  guideMarkdown?: string
  bodyMarkdown?: string
  done?: boolean
  draft?: boolean
  principles?: readonly string[]
}

export async function decideStepClaim(id: TaskStepId, decision: ClaimDecision): Promise<TaskStep> {
  return request(async () =>
    TaskStepSchema.parse(await apiClient(`/api/steps/${id}/review`, { method: 'POST', body: decision }))
  )
}

export async function fetchSteps(): Promise<TaskStep[]> {
  return request(async () => TaskStepListSchema.parse(await apiClient('/api/steps')))
}

export async function createStep(
  taskId: TaskId,
  title: string,
  bodyMarkdown?: string
): Promise<TaskStep> {
  return request(async () =>
    TaskStepSchema.parse(
      await apiClient(`/api/tasks/${taskId}/steps`, {
        method: 'POST',
        body: { title, bodyMarkdown: bodyMarkdown ?? null }
      })
    )
  )
}

export async function patchStep(id: TaskStepId, patch: TaskStepPatch): Promise<TaskStep> {
  return request(async () =>
    TaskStepSchema.parse(await apiClient(`/api/steps/${id}`, { method: 'PATCH', body: patch }))
  )
}

export async function moveStep(id: TaskStepId, position: number): Promise<TaskStep[]> {
  return request(async () =>
    TaskStepListSchema.parse(
      await apiClient(`/api/steps/${id}/move`, { method: 'POST', body: { position } })
    )
  )
}

/** Sends a claimed step back for another pass; the server keeps its detail as a sealed pass. */
export async function sendBackStep(id: TaskStepId): Promise<TaskStep> {
  return request(async () =>
    TaskStepSchema.parse(await apiClient(`/api/steps/${id}/send-back`, { method: 'POST' }))
  )
}

/** Makes a step open a fresh session, or join the one running; answers the task's whole checklist. */
export async function setStepSession(id: TaskStepId, startsSession: boolean): Promise<TaskStep[]> {
  return request(async () =>
    TaskStepListSchema.parse(
      await apiClient(`/api/steps/${id}/session`, { method: 'PATCH', body: { startsSession } })
    )
  )
}

/** Sets the provider of the session a step opens, while none of its steps has started; answers the task's whole checklist. */
export async function chooseSessionProvider(id: TaskStepId, provider: SessionProvider): Promise<TaskStep[]> {
  return request(async () =>
    TaskStepListSchema.parse(
      await apiClient(`/api/steps/${id}/session-provider`, { method: 'PATCH', body: { provider } })
    )
  )
}

export async function deleteStep(id: TaskStepId): Promise<void> {
  await request(() => apiClient(`/api/steps/${id}`, { method: 'DELETE' }))
}
