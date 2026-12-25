import { setsOf } from '@/features/principles/lib/principle-library'
import type { PrincipleLanguage, PrincipleSet } from '@/features/principles/model/principles'

export interface PlaceColumn {
  readonly id: string
  readonly name: string
  readonly kind: 'language' | 'framework' | 'own'
  readonly counts: Readonly<Record<string, number>>
}

/** The columns a principle can be filed in, one group per language. */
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
    kind: set.parentId ? 'framework' : 'language',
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
