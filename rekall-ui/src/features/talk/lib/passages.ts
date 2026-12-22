import type { Passage, PointedElement, TalkPlace } from '@/features/talk/model/talk'

/** Words said where the last passage was said continue it; anywhere else they start a new one. */
export function addWords(passages: readonly Passage[], place: TalkPlace, words: string): readonly Passage[] {
  const said = words.trim()
  if (said === '') return passages
  const last = passages.at(-1)
  if (last?.place.address !== place.address) return [...passages, newPassage(place, null, said)]
  return [...passages.slice(0, -1), { ...last, words: `${last.words.trimEnd()} ${said}`.trimStart() }]
}

/** Pointing again before saying anything corrects the last pick instead of leaving a silent one behind. */
export function addPointed(passages: readonly Passage[], place: TalkPlace, pointed: PointedElement): readonly Passage[] {
  const last = passages.at(-1)
  if (last?.pointed && isSilent(last)) return [...passages.slice(0, -1), { ...last, place, pointed }]
  return [...passages, newPassage(place, pointed, '')]
}

export function editWords(passages: readonly Passage[], id: string, words: string): readonly Passage[] {
  return passages.map((passage) => (passage.id === id ? { ...passage, words } : passage))
}

export function removePassage(passages: readonly Passage[], id: string): readonly Passage[] {
  return passages.filter((passage) => passage.id !== id)
}

export function isSilent(passage: Passage): boolean {
  return passage.words.trim() === ''
}

function newPassage(place: TalkPlace, pointed: PointedElement | null, words: string): Passage {
  return { id: crypto.randomUUID(), place, pointed, words }
}
