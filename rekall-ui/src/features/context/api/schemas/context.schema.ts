import { z } from 'zod'

const PieceReasonSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ALWAYS') }),
  z.object({ kind: z.literal('NAMED_BY_STEP'), number: z.number().int(), title: z.string(), otherSteps: z.number().int() }),
  z.object({ kind: z.literal('NAMED_BY_TASK') }),
  z.object({ kind: z.literal('AUTO_COMMIT_OFF') }),
  z.object({ kind: z.literal('NOT_NAMED') })
])

const PrinciplePieceSchema = z.object({
  name: z.string(),
  language: z.string().nullable(),
  kind: z.enum(['GENERAL', 'LANGUAGE', 'FRAMEWORK', 'OWN']),
  characters: z.number().int(),
  loads: z.boolean(),
  reason: PieceReasonSchema
})

export const ContextSizeSchema = z.object({
  characters: z.number().int(),
  estimatedTokens: z.number().int(),
  parts: z.array(
    z.object({
      label: z.string(),
      characters: z.number().int(),
      reference: z.boolean(),
      pieces: z.array(PrinciplePieceSchema)
    })
  )
})
