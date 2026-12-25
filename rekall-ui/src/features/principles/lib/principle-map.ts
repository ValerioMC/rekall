import type { PrincipleTopic } from '@/features/principles/model/principles'
import type { PrincipleId, PrincipleTopicId } from '@/model/branded'

export interface MapPrinciple {
  readonly id: PrincipleId
  readonly topicId: PrincipleTopicId
  readonly title: string
  readonly bodyMarkdown: string
}

/** One column of a map. `group` names the run of columns it opens; `closesGroup` ends that run. */
export interface MapLayer {
  readonly id: string
  readonly name: string
  readonly kind: 'language' | 'framework' | 'own'
  readonly group: string
  readonly closesGroup: boolean
  readonly principles: readonly MapPrinciple[]
  /** The language a framework refines. */
  readonly over?: string
  /** Only reports: an empty square says so, and nothing is added from the map. */
  readonly silent?: boolean
}

export interface MapCell {
  readonly layer: MapLayer
  readonly principles: readonly MapPrinciple[]
}

export interface MapRow {
  readonly topic: PrincipleTopic
  readonly cells: readonly MapCell[]
}

export function principleMap(layers: readonly MapLayer[], topics: readonly PrincipleTopic[]): MapRow[] {
  return topics.map((topic) => ({
    topic,
    cells: layers.map((layer) => ({
      layer,
      principles: layer.principles.filter((principle) => principle.topicId === topic.id)
    }))
  }))
}

/** The layers whose word counts on a topic where another layer speaks too. Two frameworks of one language do not rank. */
export function winningLayers(cells: readonly MapCell[]): string[] {
  const spoken = cells.filter((cell) => cell.principles.length > 0).map((cell) => cell.layer)
  const own = spoken.find((layer) => layer.kind === 'own')
  if (own) return spoken.length > 1 ? [own.id] : []
  return spoken
    .filter(
      (layer) =>
        layer.over !== undefined &&
        spoken.some((other) => other.id === layer.over) &&
        spoken.filter((other) => other.over === layer.over).length === 1
    )
    .map((layer) => layer.id)
}
