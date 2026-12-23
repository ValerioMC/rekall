import { z } from 'zod'
import { asPrincipleId, asPrincipleSetId, asProjectId } from '@/model/branded'

export const PrincipleUseSchema = z.object({
  projectId: z.string().uuid().transform(asProjectId),
  projectTitle: z.string(),
  adoptsSet: z.boolean()
})

export const LibraryPrincipleSchema = z.object({
  id: z.string().uuid().transform(asPrincipleId),
  title: z.string(),
  bodyMarkdown: z.string(),
  updatedAt: z.string(),
  usedBy: z.array(PrincipleUseSchema)
})

export const PrincipleSetSchema = z.object({
  id: z.string().uuid().transform(asPrincipleSetId),
  name: z.string(),
  description: z.string().nullable(),
  principles: z.array(LibraryPrincipleSchema),
  usedBy: z.array(PrincipleUseSchema)
})

export const PrincipleSetListSchema = z.array(PrincipleSetSchema)

export const PrincipleRecordSchema = z.object({
  id: z.string().uuid().transform(asPrincipleId),
  setId: z.string().uuid().transform(asPrincipleSetId).nullable(),
  projectId: z.string().uuid().transform(asProjectId).nullable(),
  title: z.string(),
  bodyMarkdown: z.string(),
  updatedAt: z.string()
})

export const PrincipleViewSchema = z.object({
  id: z.string().uuid().transform(asPrincipleId),
  title: z.string(),
  bodyMarkdown: z.string()
})

export const PrincipleOriginSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('SET'),
    id: z.string().uuid().transform(asPrincipleSetId),
    name: z.string(),
    adopted: z.boolean()
  }),
  z.object({
    kind: z.literal('PROJECT')
  })
])

export const PrincipleGroupSchema = z.object({
  origin: PrincipleOriginSchema,
  principles: z.array(PrincipleViewSchema)
})

export const ProjectPrinciplesSchema = z.object({
  setIds: z.array(z.string().uuid().transform(asPrincipleSetId)),
  principleIds: z.array(z.string().uuid().transform(asPrincipleId)),
  groups: z.array(PrincipleGroupSchema),
  totalCharacters: z.number().int().nonnegative()
})

export const PrincipleStreamEventSchema = z.object({
  projectId: z.string().uuid().transform(asProjectId).nullable()
})
