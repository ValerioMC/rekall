import type { ChatStatus } from '@/features/chat/lib/chat-status'
import { SESSION_PROVIDER_LABEL, type SessionProvider } from '@/features/claude/model/session-provider'
import type { PlanPosition } from './plan-rail'

const STATE_WORD: Readonly<Record<ChatStatus, string>> = {
  connecting: 'connecting',
  working: 'working',
  idle: 'ready',
  waiting: 'waiting for you',
  reconnecting: 'reconnecting',
  ended: 'ended'
}

/** "step 5 of 6", or null while the plan has no step at hand. */
export function stepPlace(position: PlanPosition): string | null {
  return position.stepNumber ? `step ${position.stepNumber} of ${position.total}` : null
}

export function chatStateWord(status: ChatStatus): string {
  return STATE_WORD[status]
}

/** Why the key to a new session names this provider: the plan's, or else the header's. */
export function providerReason(provider: SessionProvider, planned: SessionProvider | null, position: PlanPosition): string {
  const label = SESSION_PROVIDER_LABEL[provider]
  if (planned === provider && position.stepNumber) return `Step ${position.stepNumber} is planned on ${label}, so Rekall starts it there.`
  return 'No step plans a provider, so Rekall uses the one on the header.'
}
