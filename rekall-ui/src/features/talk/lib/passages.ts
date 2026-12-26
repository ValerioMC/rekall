import type { Passage, PointedElement, SaidPassage, TalkPlace } from '@/features/talk/model/talk'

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

/** What is left to send after `sent` went out: words that joined a sent passage meanwhile stay, without its pick. */
export function withoutSent(passages: readonly Passage[], sent: readonly Passage[]): readonly Passage[] {
  return passages.flatMap((passage) => {
    const before = sent.find(({ id }) => id === passage.id)
    return before ? unsentPart(passage, before) : [passage]
  })
}

function unsentPart(passage: Passage, before: Passage): readonly Passage[] {
  if (passage.pointed !== before.pointed || !passage.words.startsWith(before.words)) return [passage]
  const words = passage.words.slice(before.words.length).trim()
  return words === '' ? [] : [{ ...passage, pointed: null, words }]
}

/** A pick on the screen of the passage before it, which has already named that screen. */
export function repeatsScreen(passages: readonly SaidPassage[], index: number): boolean {
  const passage = passages[index]
  return Boolean(passage?.pointed) && passages[index - 1]?.place.address === passage?.place.address
}

export function isSilent(passage: SaidPassage): boolean {
  return passage.words.trim() === ''
}

export function saysSomething(passage: SaidPassage): boolean {
  return passage.pointed !== null || !isSilent(passage)
}

function newPassage(place: TalkPlace, pointed: PointedElement | null, words: string): Passage {
  return { id: crypto.randomUUID(), place, pointed, words }
}
