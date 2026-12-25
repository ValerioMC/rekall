import { z } from 'zod'
import { SESSION_PROVIDERS } from '@/features/claude/model/session-provider'
import { ConnectionKindSchema } from '@/features/connection/api/schemas/connection.schema'
import { asConnectionId, asKnowledgeChangeId, asProjectId, asProjectSectionId, asTaskId, asTerminalId } from '@/model/branded'

const LEGACY_PLAN_FLOW = 'PLAN_FLOW'

function planFlowAsPlan(mode: unknown): unknown {
  return mode === LEGACY_PLAN_FLOW ? 'PLAN' : mode
}

export const ChatSessionStateSchema = z.enum(['working', 'waiting', 'idle', 'ended'])

const seedText = z
  .string()
  .nullish()
  .transform((text) => text ?? undefined)

const PrincipleSeedSchema = z.object({
  language: seedText,
  framework: seedText,
  topic: seedText,
  idea: seedText
})

export const TerminalSchema = z.object({
  id: z.string().uuid().transform(asTerminalId),
  projectId: z.string().uuid().transform(asProjectId),
  taskId: z.string().uuid().transform(asTaskId).nullable(),
  anchors: z.string(),
  workingDir: z.string(),
  projectLabel: z.string(),
  taskCode: z.string().nullable(),
  taskTitle: z.string().nullable(),
  mode: z.preprocess(planFlowAsPlan, z.enum(['WORK', 'PLAN', 'REPLAN', 'REVISE', 'REFINE', 'DISCUSS', 'REWRITE_FIX', 'REWRITE_RESTRUCTURE', 'GENERATE', 'EXPLAIN', 'RECONCILE_DIAGRAM', 'ASK_STEP', 'INVENTORY', 'ASSESS', 'ASSESS_ALL', 'AUTOCONFIGURE', 'CONSOLIDATE', 'BLUEPRINT', 'SCAN_COMPONENTS', 'MERGE', 'ENRICH', 'HARVEST', 'DISCUSS_PAGE', 'DISCUSS_KNOWLEDGE', 'DISCUSS_PRINCIPLE'])),
  discussion: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('page'), id: z.string().uuid().transform(asProjectSectionId) }),
      z.object({ kind: z.literal('change'), id: z.string().uuid().transform(asKnowledgeChangeId) })
    ])
    .optional(),
  principle: PrincipleSeedSchema.optional(),
  provider: z.enum(SESSION_PROVIDERS).default('CLAUDE'),
  skipPermissions: z.boolean(),
  model: z.string().nullable(),
  effort: z.string().nullable(),
  kind: z.enum(['TERMINAL', 'CHAT']).default('TERMINAL'),
  live: z.boolean(),
  awaitingPermission: z.boolean().default(false),
  worksSteps: z.boolean().default(false),
  chatState: ChatSessionStateSchema.nullable().default(null),
  startedAt: z.string(),
  lastActivityAt: z.string(),
  connections: z
    .array(
      z.object({
        connectionId: z.string().uuid().transform(asConnectionId),
        label: z.string(),
        kind: ConnectionKindSchema,
        credentialSet: z.boolean()
      })
    )
    .default([])
})

export const TerminalListSchema = z.array(TerminalSchema)
