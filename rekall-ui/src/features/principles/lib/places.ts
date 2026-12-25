import { kindOf, setsOf } from '@/features/principles/lib/principle-library'
import type { PlaceKind, PrincipleLanguage, PrincipleSet } from '@/features/principles/model/principles'

export interface PlaceColumn {
  readonly id: string
  readonly name: string
  readonly kind: PlaceKind
  readonly counts: Readonly<Record<string, number>>
}

export interface PlaceGroup {
  readonly id: string
  readonly name: string
  readonly columns: readonly PlaceColumn[]
}

export function countByTopic(principles: readonly { readonly topicId: string }[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const principle of principles) counts[principle.topicId] = (counts[principle.topicId] ?? 0) + 1
  return counts
}

function columnOf(set: PrincipleSet): PlaceColumn {
  return {
    id: set.id,
    name: set.name,
    kind: kindOf(set),
    counts: countByTopic(set.principles)
  }
}

export function placeGroups(languages: readonly PrincipleLanguage[]): PlaceGroup[] {
  return languages.map((language) => ({
    id: language.language.id,
    name: language.language.name,
    columns: setsOf(language).map(columnOf)
  }))
}
