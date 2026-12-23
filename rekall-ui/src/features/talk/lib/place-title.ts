import { PROJECT_TAB_LABEL } from '@/features/project/model/project-page'
import { placeKind } from '@/features/talk/lib/place-kind'
import type { TalkPlace } from '@/features/talk/model/talk'

const BEFORE_RECORD = ` · ${PROJECT_TAB_LABEL.knowledge} · `

/** How the panel names a place: a knowledge page by its own title. The message keeps the full name. */
export function placeTitle(place: TalkPlace): string {
  const start = placeKind(place) === 'knowledge' ? place.title.indexOf(BEFORE_RECORD) : -1
  return start < 0 ? place.title : place.title.slice(start + BEFORE_RECORD.length)
}
