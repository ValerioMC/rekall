import { z } from 'zod'
import { asKnowledgeVersionId, asProjectConnectionId, asProjectId, asTaskId } from '@/model/branded'

const VersionEntrySchema = z.object({
  name: z.string(),
  address: z.string(),
  environment: z.string(),
  note: z.string(),
  projectConnectionId: z.string().uuid().transform(asProjectConnectionId).nullable(),
  sourceTaskId: z.string().uuid().transform(asTaskId).nullable()
})

const RecordStateSchema = z.discriminatedUnion('subject', [
  z.object({ subject: z.literal('PAGE'), title: z.string(), area: z.string(), body: z.string(), entries: z.array(VersionEntrySchema) }),
  z.object({ subject: z.literal('COMPONENT'), name: z.string(), folder: z.string(), summary: z.string(), description: z.string() }),
  z.object({ subject: z.literal('BLUEPRINT'), markdown: z.string() })
])

export const VersionSchema = z.object({
  id: z.string().uuid().transform(asKnowledgeVersionId),
  projectId: z.string().uuid().transform(asProjectId),
  recordId: z.string().uuid(),
  snapshot: RecordStateSchema,
  reason: z.string(),
  sourceTaskCodes: z.array(z.string()),
  createdAt: z.string()
})

export const VersionListSchema = z.array(VersionSchema)
