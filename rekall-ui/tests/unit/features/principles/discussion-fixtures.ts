import type { Project } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'
import type { ProjectPrinciples } from '@/features/principles/model/principles'
import type { ProjectId, TerminalId } from '@/model/branded'
import { chatSession } from '../chat/support'
import { ORION_ID, VEGA_ID } from './principle-fixtures'

export const SESSION_ID = 'talk-1' as TerminalId
export const STARTED = '2026-12-24T10:00:00Z'
export const AFTER = '2026-12-24T10:20:00Z'

export const followsNothing: ProjectPrinciples = { setIds: [], principleIds: [], leftOutIds: [], groups: [], totalCharacters: 0 }

export function discussionSession(over: Partial<Terminal> = {}): Terminal {
  return chatSession({
    id: SESSION_ID,
    projectId: VEGA_ID,
    taskId: null,
    taskCode: null,
    taskTitle: null,
    mode: 'DISCUSS_PRINCIPLE',
    startedAt: STARTED,
    lastActivityAt: STARTED,
    chatState: 'idle',
    principle: { idea: 'Keep handlers thin', language: 'Rust', framework: 'Tauri', topic: 'Errors' },
    ...over
  })
}

export function projectWith(id: ProjectId, title: string, repoFolder: string | null): Project {
  return { id, title, label: title.toLowerCase(), repoFolder, status: 'ACTIVE' } as unknown as Project
}

export const vega = projectWith(VEGA_ID, 'Vega', '/code/vega')
export const orion = projectWith(ORION_ID, 'Orion', null)
