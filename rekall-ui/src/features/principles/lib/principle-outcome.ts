import { receiversOf, type ProjectLine } from '@/features/principles/lib/move-impact'
import { isTicked, tickedCount, useOfSource } from '@/features/principles/lib/project-choice'
import type {
  PrincipleChoiceInput,
  PrincipleSet,
  PrincipleTopic,
  PrincipleView
} from '@/features/principles/model/principles'
import type { PrincipleId, PrincipleSetId } from '@/model/branded'

export interface SavedPrinciple {
  readonly id: PrincipleId
  readonly title: string
  readonly topic: string
  readonly setId: PrincipleSetId | null
  readonly rewritten: boolean
  readonly savedAt: number
}

export type Reach =
  | { readonly kind: 'own' }
  | { readonly kind: 'followed'; readonly count: number }
  | { readonly kind: 'picked' }
  | { readonly kind: 'left-out' }
  | { readonly kind: 'unfollowed'; readonly picks: boolean }

export interface PrincipleOutcome {
  readonly saved: SavedPrinciple
  readonly set: PrincipleSet | null
  readonly reach: Reach
  readonly receivers: readonly ProjectLine[]
}

interface Written {
  readonly id: PrincipleId
  readonly title: string
  readonly createdAt: string
  readonly updatedAt: string
}

export interface PrincipleShelves {
  readonly sets: readonly PrincipleSet[]
  readonly topics: readonly PrincipleTopic[]
  readonly own: readonly PrincipleView[]
}

function savedPrinciple(written: Written, topic: string, setId: PrincipleSetId | null, startedAt: number): SavedPrinciple {
  return {
    id: written.id,
    title: written.title,
    topic,
    setId,
    rewritten: Date.parse(written.createdAt) < startedAt,
    savedAt: Date.parse(written.updatedAt)
  }
}

export function savedSince(startedAt: string, { sets, topics, own }: PrincipleShelves): SavedPrinciple[] {
  const start = Date.parse(startedAt)
  const topicNames = new Map(topics.map((topic) => [topic.id, topic.name]))
  const shared = sets.flatMap((set) =>
    set.principles.map((principle) => savedPrinciple(principle, topicNames.get(principle.topicId) ?? '', set.id, start))
  )
  return [...shared, ...own.map((principle) => savedPrinciple(principle, principle.topic, null, start))]
    .filter((principle) => principle.savedAt >= start)
    .sort((first, second) => second.savedAt - first.savedAt)
}

export function reachOf(choice: PrincipleChoiceInput, set: PrincipleSet, id: PrincipleId): Reach {
  const use = useOfSource(choice, set)
  if (use === 'whole') return isTicked(choice, set, id) ? { kind: 'followed', count: tickedCount(choice, set) } : { kind: 'left-out' }
  return isTicked(choice, set, id) ? { kind: 'picked' } : { kind: 'unfollowed', picks: use === 'chosen' }
}

export function outcomeOf(saved: SavedPrinciple, sets: readonly PrincipleSet[], choice: PrincipleChoiceInput): PrincipleOutcome {
  const set = sets.find((candidate) => candidate.id === saved.setId) ?? null
  const principle = set?.principles.find((candidate) => candidate.id === saved.id) ?? null
  return {
    saved,
    set,
    reach: set ? reachOf(choice, set, saved.id) : { kind: 'own' },
    receivers: set && principle && saved.rewritten ? receiversOf(set, principle) : []
  }
}
