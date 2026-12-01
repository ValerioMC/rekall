import { z } from 'zod'

export const AntigravityModelsSchema = z.array(
  z.object({
    model: z.string(),
    displayName: z.string()
  })
)

export const AntigravitySetupSchema = z.object({
  status: z.enum(['CONNECTED', 'NOT_CONNECTED', 'CLI_MISSING'])
})

export const AntigravityUsageBucketSchema = z.object({
  id: z.string(),
  group: z.string(),
  name: z.string(),
  window: z.string(),
  usedPercent: z.number(),
  resetsAt: z.string().nullable()
})

export const AntigravityUsageSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('CLI_MISSING') }),
  z.object({ status: z.literal('UNAVAILABLE') }),
  z.object({
    status: z.literal('OK'),
    buckets: z.array(AntigravityUsageBucketSchema),
    fetchedAt: z.string()
  })
])
