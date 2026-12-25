import type { PrincipleChoiceInput, PrincipleSet } from '@/features/principles/model/principles'
import type { PrincipleId } from '@/model/branded'

export type SourceUse = 'none' | 'chosen' | 'whole'

export function choiceOf(current: PrincipleChoiceInput): PrincipleChoiceInput {
  return { setIds: current.setIds, principleIds: current.principleIds, leftOutIds: current.leftOutIds }
}

export function useOfSource(choice: PrincipleChoiceInput, set: PrincipleSet): SourceUse {
  if (choice.setIds.includes(set.id)) return 'whole'
  return set.principles.some((principle) => choice.principleIds.includes(principle.id)) ? 'chosen' : 'none'
}

export function isTicked(choice: PrincipleChoiceInput, set: PrincipleSet, id: PrincipleId): boolean {
  return choice.setIds.includes(set.id) ? !choice.leftOutIds.includes(id) : choice.principleIds.includes(id)
}

export function tickedCount(choice: PrincipleChoiceInput, set: PrincipleSet): number {
  return set.principles.filter((principle) => isTicked(choice, set, principle.id)).length
}

function without<T>(list: readonly T[], gone: ReadonlySet<T>): T[] {
  return list.filter((item) => !gone.has(item))
}

function idsOf(set: PrincipleSet): ReadonlySet<PrincipleId> {
  return new Set(set.principles.map((principle) => principle.id))
}

/** Everything the set holds, now and later; single picks of it stop meaning anything. */
export function takeWhole(choice: PrincipleChoiceInput, set: PrincipleSet): PrincipleChoiceInput {
  const own = idsOf(set)
  return {
    setIds: [...choice.setIds.filter((id) => id !== set.id), set.id],
    principleIds: without(choice.principleIds, own),
    leftOutIds: without(choice.leftOutIds, own)
  }
}

/** A whole set narrowed to what it gives today: later additions are not taken. */
export function keepToday(choice: PrincipleChoiceInput, set: PrincipleSet): PrincipleChoiceInput {
  const own = idsOf(set)
  const followed = [...own].filter((id) => isTicked(choice, set, id))
  return {
    setIds: choice.setIds.filter((id) => id !== set.id),
    principleIds: [...without(choice.principleIds, own), ...followed],
    leftOutIds: without(choice.leftOutIds, own)
  }
}

export function stopUsing(choice: PrincipleChoiceInput, set: PrincipleSet): PrincipleChoiceInput {
  const own = idsOf(set)
  return {
    setIds: choice.setIds.filter((id) => id !== set.id),
    principleIds: without(choice.principleIds, own),
    leftOutIds: without(choice.leftOutIds, own)
  }
}

export function tick(
  choice: PrincipleChoiceInput,
  set: PrincipleSet,
  ids: readonly PrincipleId[],
  ticked: boolean
): PrincipleChoiceInput {
  const touched = new Set(ids)
  if (choice.setIds.includes(set.id)) {
    const kept = without(choice.leftOutIds, touched)
    return { ...choiceOf(choice), leftOutIds: ticked ? kept : [...kept, ...ids] }
  }
  const kept = without(choice.principleIds, touched)
  return { ...choiceOf(choice), principleIds: ticked ? [...kept, ...ids] : kept }
}
