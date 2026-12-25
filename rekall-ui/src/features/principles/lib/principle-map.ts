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
