import type { PlaceKind } from '@/common/shell/history-place'
import type { TalkPlace } from '@/features/talk/model/talk'

const KNOWLEDGE_ADDRESS = /^\/projects\/[^/]+\/knowledge(?=[/?#]|$)/

/** The history's mark for a place, read from its anchor and address: a sent message carries no other hint. */
export function placeKind({ anchor, address }: TalkPlace): PlaceKind {
  if (anchor === null) return 'screen'
  if (/\btask:/.test(anchor)) return 'task'
  return KNOWLEDGE_ADDRESS.test(address) ? 'knowledge' : 'project'
}
