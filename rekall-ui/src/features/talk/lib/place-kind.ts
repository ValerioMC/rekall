import type { PlaceKind } from '@/common/shell/history-place'
import type { TalkPlace } from '@/features/talk/model/talk'

/** The history's mark for a place, read from its anchor: a sent message carries no other hint. */
export function placeKind({ anchor }: TalkPlace): PlaceKind {
  if (anchor === null) return 'screen'
  return /\btask:/.test(anchor) ? 'task' : 'project'
}
