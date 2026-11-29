import { z } from 'zod'
import { asKnowledgeEntryId, asProjectConnectionId, asProjectId, asProjectSectionId, asTaskId } from '@/model/branded'

export const EntrySchema = z.object({
  id: z.string().uuid().transform(asKnowledgeEntryId),
  projectId: z.string().uuid().transform(asProjectId),
  sectionId: z.string().uuid().transform(asProjectSectionId),
  name: z.string(),
  address: z.string(),
  environment: z.string(),
  note: z.string(),
  projectConnectionId: z.string().uuid().transform(asProjectConnectionId).nullable(),
  connectionLabel: z.string().nullable(),
  sourceTaskId: z.string().uuid().transform(asTaskId).nullable(),
  sourceTaskCode: z.string().nullable(),
  position: z.number().int()
})

export const EntryListSchema = z.array(EntrySchema)
