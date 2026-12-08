import { z } from 'zod'

export const DeveloperProfileSchema = z.object({
  role: z.string(),
  familiarWith: z.string(),
  learning: z.string(),
  preferences: z.string()
})
