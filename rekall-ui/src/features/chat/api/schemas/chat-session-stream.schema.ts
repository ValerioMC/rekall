import { z } from 'zod'
import { ChatSessionStateSchema } from '@/features/claude/api/schemas/terminal.schema'
import { asProjectId, asTaskId, asTerminalId } from '@/model/branded'

export const ChatSessionStreamEventSchema = z.object({
  terminalId: z.string().min(1).transform(asTerminalId),
  taskId: z.string().min(1).transform(asTaskId).nullable(),
  projectId: z.string().min(1).transform(asProjectId),
  state: ChatSessionStateSchema,
  awaitingPermission: z.boolean()
})
