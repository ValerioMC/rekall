import { z } from 'zod'
import { asPrincipleId, asPrincipleSetId, asPrincipleTopicId, asProjectId } from '@/model/branded'

export const PrincipleUseSchema = z.object({
  projectId: z.string().uuid().transform(asProjectId),
  projectTitle: z.string(),
  adoptsSet: z.boolean()
})

export const PrincipleTopicSchema = z.object({
  id: z.string().uuid().transform(asPrincipleTopicId),
  name: z.string(),
  hint: z.string().nullable(),
  position: z.number().int()
})

export const PrincipleTopicListSchema = z.array(PrincipleTopicSchema)

export const LibraryPrincipleSchema = z.object({
  id: z.string().uuid().transform(asPrincipleId),
  topicId: z.string().uuid().transform(asPrincipleTopicId),
  title: z.string(),
  bodyMarkdown: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  usedBy: z.array(PrincipleUseSchema),
  leftOutBy: z.array(PrincipleUseSchema)
})

export const PrincipleSetSchema = z.object({
  id: z.string().uuid().transform(asPrincipleSetId),
  parentId: z.string().uuid().transform(asPrincipleSetId).nullable(),
  name: z.string(),
  description: z.string().nullable(),
  general: z.boolean(),
  filePatterns: z.array(z.string()),
  packageNames: z.array(z.string()),
  principles: z.array(LibraryPrincipleSchema),
  usedBy: z.array(PrincipleUseSchema)
})

export const PrincipleSetListSchema = z.array(PrincipleSetSchema)

export const PrincipleRecordSchema = z.object({
  id: z.string().uuid().transform(asPrincipleId),
  setId: z.string().uuid().transform(asPrincipleSetId).nullable(),
  projectId: z.string().uuid().transform(asProjectId).nullable(),
  topicId: z.string().uuid().transform(asPrincipleTopicId),
  title: z.string(),
  bodyMarkdown: z.string(),
  updatedAt: z.string()
})

export const PrincipleViewSchema = z.object({
  id: z.string().uuid().transform(asPrincipleId),
  topicId: z.string().uuid().transform(asPrincipleTopicId),
  topic: z.string(),
  title: z.string(),
  bodyMarkdown: z.string(),
  createdAt: z.string(),
  updatedAt: z.string()
})

export const PrincipleOriginSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('SET'),
    id: z.string().uuid().transform(asPrincipleSetId),
    name: z.string(),
    language: z.string().nullable(),
    general: z.boolean(),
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
  leftOutIds: z.array(z.string().uuid().transform(asPrincipleId)),
  groups: z.array(PrincipleGroupSchema),
  totalCharacters: z.number().int().nonnegative()
})

export const PrincipleImportEntrySchema = z.object({
  topic: z.string(),
  title: z.string(),
  bodyMarkdown: z.string(),
  state: z.enum(['NEW', 'SAME', 'DIFFERENT']),
  leftOut: z.boolean(),
  held: z
    .object({
      id: z.string().uuid().transform(asPrincipleId),
      topic: z.string(),
      bodyMarkdown: z.string(),
      otherProjects: z.array(z.string())
    })
    .nullable()
})

export const PrincipleImportSourceSchema = z.object({
  language: z.string(),
  framework: z.string().nullable(),
  use: z.enum(['WHOLE', 'CHOSEN']),
  applyingBeyondFile: z.number().int().nonnegative(),
  principles: z.array(PrincipleImportEntrySchema)
})

export const PrincipleImportPreviewSchema = z.object({
  projectTitle: z.string(),
  newLanguages: z.array(z.string()),
  newFrameworks: z.array(z.string()),
  newTopics: z.array(z.string()),
  sources: z.array(PrincipleImportSourceSchema),
  own: z.array(PrincipleImportEntrySchema),
  principlesAfter: z.number().int().nonnegative(),
  changesChoice: z.boolean()
})

export const PrincipleImportResultSchema = z.object({
  added: z.number().int().nonnegative(),
  rewritten: z.number().int().nonnegative(),
  kept: z.number().int().nonnegative(),
  principles: ProjectPrinciplesSchema
})

export const PrincipleStreamEventSchema = z.object({
  projectId: z.string().uuid().transform(asProjectId).nullable()
})
