import { z } from 'zod'
import { asProjectId } from '@/model/branded'

export const KnowledgeStreamEventSchema = z.object({
  projectId: z.string().uuid().transform(asProjectId)
})
