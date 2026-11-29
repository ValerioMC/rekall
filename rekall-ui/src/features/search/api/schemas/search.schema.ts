import { z } from 'zod'
import { asDocumentId, asKnowledgeEntryId, asProjectId, asProjectSectionId, asTaskId, asTaskStepId } from '@/model/branded'

export const SearchHitSchema = z.object({
  kind: z.enum(['DESCRIPTION', 'STEP', 'WRAPUP', 'NOTE', 'PAGE', 'ENTRY']),
  projectId: z.string().uuid().transform(asProjectId),
  taskId: z.string().uuid().transform(asTaskId).nullable(),
  stepId: z.string().uuid().transform(asTaskStepId).nullable(),
  documentId: z.string().uuid().transform(asDocumentId).nullable(),
  pageId: z.string().uuid().transform(asProjectSectionId).nullable(),
  entryId: z.string().uuid().transform(asKnowledgeEntryId).nullable(),
  title: z.string(),
  where: z.string(),
  excerpt: z.string()
})

export const SearchHitListSchema = z.array(SearchHitSchema)
