import { z } from 'zod'
import { asProjectId, asTaskId } from '@/model/branded'
import { PREVIEW_STREAM_ACTIONS } from '@/features/preview/model/preview'

const taskId = z.string().uuid().transform(asTaskId)
const projectId = z.string().uuid().transform(asProjectId)

export const PreviewSessionSchema = z.object({
  id: z.string(),
  taskId,
  projectId,
  taskCode: z.string(),
  browserUrl: z.string().url(),
  revision: z.string().uuid(),
  startedAt: z.string(),
  commentsSent: z.number().int().nonnegative()
})

export const PreviewSessionListSchema = z.array(PreviewSessionSchema)

export const PreviewSessionStreamEventSchema = z.object({
  action: z.enum(PREVIEW_STREAM_ACTIONS),
  taskId,
  projectId,
  preview: PreviewSessionSchema.nullable()
})
