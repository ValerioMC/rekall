import { z } from 'zod'

export const CoverageSchema = z.object({
  executed: z.number().int(),
  covered: z.number().int(),
  due: z.number().int()
})
