import { z } from 'zod'
import { asDiagramId, asWalkthroughNoteId } from '@/model/branded'
import type { WalkthroughNote, WalkthroughNoteStreamEvent } from '@/features/diagram/model/walkthrough-note'

export const WalkthroughNoteSchema: z.ZodType<WalkthroughNote, z.ZodTypeDef, unknown> = z.object({
  id: z.string().transform(asWalkthroughNoteId),
  diagramId: z.string().transform(asDiagramId),
  sheet: z.number().int(),
  message: z.string(),
  author: z.enum(['PERSON', 'SESSION']),
  question: z.string().nullish().transform((value) => value ?? null),
  body: z.string(),
  createdAt: z.string(),
  updatedAt: z.string()
})

export const WalkthroughNoteListSchema = z.array(WalkthroughNoteSchema)

export const WalkthroughNoteStreamEventSchema: z.ZodType<WalkthroughNoteStreamEvent, z.ZodTypeDef, unknown> = z.object({
  diagramId: z.string().transform(asDiagramId)
})
