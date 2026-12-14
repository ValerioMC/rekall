import { z } from 'zod'
import { SESSION_PROVIDERS } from '@/features/claude/model/session-provider'
import { asTaskId } from '@/model/branded'
import {
  RUN_QUEUE_ITEM_STATES,
  RUN_QUEUE_STATES,
  RUN_QUEUE_STEP_STATES,
  asRunQueueItemId
} from '@/features/queue/model/runQueue'

export const RunQueueStepSchema = z.object({
  title: z.string(),
  state: z.enum(RUN_QUEUE_STEP_STATES),
  current: z.boolean()
})

export const RunQueueWaitSchema = z.object({
  anchor: z.string(),
  title: z.string(),
  awaitingReview: z.boolean(),
  inQueue: z.boolean()
})

const QueuedClaudeOptionsSchema = z.object({
  model: z.string().nullable(),
  effort: z.string().nullable()
})

const QueuedCodexOptionsSchema = QueuedClaudeOptionsSchema.extend({ skipPermissions: z.boolean() })

const QueuedAntigravityOptionsSchema = z.object({
  model: z.string().nullable(),
  skipPermissions: z.boolean()
})

export const RunQueueItemSchema = z.object({
  id: z.string().uuid().transform(asRunQueueItemId),
  taskId: z.string().uuid().transform(asTaskId),
  taskTitle: z.string(),
  taskCode: z.string(),
  projectLabel: z.string(),
  anchor: z.string(),
  position: z.number().int(),
  state: z.enum(RUN_QUEUE_ITEM_STATES),
  provider: z.enum(SESSION_PROVIDERS).default('CLAUDE'),
  claudeOptions: QueuedClaudeOptionsSchema.nullable().default(null),
  codexOptions: QueuedCodexOptionsSchema.nullable().default(null),
  antigravityOptions: QueuedAntigravityOptionsSchema.nullable().default(null),
  detail: z.string().nullable(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  steps: z.array(RunQueueStepSchema).default([]),
  waitingFor: z.array(RunQueueWaitSchema).default([])
})

export const RunQueueSchema = z.object({
  state: z.enum(RUN_QUEUE_STATES),
  startAt: z.string().nullable(),
  ceilingPercent: z.number().int().nullable(),
  autoSwitchProvider: z.boolean().default(false),
  skipPermissions: z.boolean(),
  model: z.string().nullable(),
  effort: z.string().nullable(),
  sessionKind: z.enum(['TERMINAL', 'CHAT']),
  parallelSessions: z.number().int().min(1).default(1),
  holdUntil: z.string().nullable(),
  holdReason: z.string().nullable(),
  items: z.array(RunQueueItemSchema),
  updatedAt: z.string()
})
