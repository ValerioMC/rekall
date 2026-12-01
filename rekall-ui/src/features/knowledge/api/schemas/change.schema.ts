import { z } from 'zod'
import { asKnowledgeChangeId, asKnowledgeRunId, asKnowledgeVersionId, asProjectId, asProjectSectionId } from '@/model/branded'

const SnapshotSchema = z.discriminatedUnion('subject', [
  z.object({ subject: z.literal('PAGE'), title: z.string(), area: z.string(), body: z.string() }),
  z.object({
    subject: z.literal('COORDINATE'),
    page: z.string(),
    pageId: z.string().uuid().transform(asProjectSectionId).nullable(),
    name: z.string(),
    environment: z.string(),
    address: z.string(),
    note: z.string(),
    connection: z.string().nullable()
  }),
  z.object({ subject: z.literal('COMPONENT'), name: z.string(), folder: z.string(), summary: z.string(), description: z.string() }),
  z.object({ subject: z.literal('BLUEPRINT'), markdown: z.string() })
])

const BlockerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('PAGE_WAITING'), changeId: z.string().uuid().transform(asKnowledgeChangeId), page: z.string() }),
  z.object({ kind: z.literal('PAGE_REJECTED'), page: z.string() })
])

export const ChangeSchema = z.object({
  id: z.string().uuid().transform(asKnowledgeChangeId),
  projectId: z.string().uuid().transform(asProjectId),
  subject: z.enum(['PAGE', 'COORDINATE', 'BLUEPRINT', 'COMPONENT']),
  action: z.enum(['ADD', 'REWRITE', 'REMOVE']),
  title: z.string(),
  before: SnapshotSchema.nullable(),
  after: SnapshotSchema.nullable(),
  reason: z.string(),
  sourceTaskCodes: z.array(z.string()),
  state: z.enum(['PENDING', 'ACCEPTED', 'REJECTED']),
  status: z.enum(['WAITING', 'ON_TRIAL', 'KEPT', 'REVERTED', 'ACCEPTED', 'REJECTED']),
  runId: z.string().uuid().transform(asKnowledgeRunId).nullable(),
  updatedAt: z.string(),
  decidedAt: z.string().nullable()
})

const PendingChangeSchema = ChangeSchema.extend({ stale: z.boolean(), blocker: BlockerSchema.nullable() })

const TrialSchema = z.object({
  alsoReverts: z.array(z.string().uuid().transform(asKnowledgeChangeId)),
  editedSince: z.boolean(),
  refusal: z.string().nullable()
})

const SettledChangeSchema = ChangeSchema.extend({
  restorableVersionId: z.string().uuid().transform(asKnowledgeVersionId).nullable(),
  trial: TrialSchema.nullable()
})

export const ChangesSchema = z.object({ pending: z.array(PendingChangeSchema), settled: z.array(SettledChangeSchema) })

export const PendingCountListSchema = z.array(z.object({ projectId: z.string().uuid().transform(asProjectId), count: z.number().int() }))
