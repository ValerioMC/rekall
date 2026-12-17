import type { ProjectId, TaskId } from '@/model/branded'

export const PREVIEW_STREAM_ACTIONS = ['started', 'updated', 'stopped'] as const

export type PreviewStreamAction = (typeof PREVIEW_STREAM_ACTIONS)[number]

export interface PreviewSession {
  readonly id: string
  readonly taskId: TaskId
  readonly projectId: ProjectId
  readonly taskCode: string
  readonly browserUrl: string
  readonly revision: string
  readonly startedAt: string
  readonly commentsSent: number
}

export interface PreviewStreamEvent {
  readonly action: PreviewStreamAction
  readonly taskId: TaskId
  readonly projectId: ProjectId
  readonly preview: PreviewSession | null
}
