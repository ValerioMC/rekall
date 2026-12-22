import type { Passage, TalkPlace } from '@/features/talk/model/talk'

/** A passage as the draft shows it, with the words still being recognised after its own. */
export interface DraftRow {
  readonly passage: Passage
  readonly provisional: string
}

export const UNCONFIRMED_PASSAGE_ID = 'unconfirmed'

/** Provisional words show where they will be filed once confirmed: on the last passage, or on one of their own. */
export function draftRows(passages: readonly Passage[], place: TalkPlace, provisional: string): readonly DraftRow[] {
  const rows = passages.map((passage) => ({ passage, provisional: '' }))
  if (provisional === '') return rows
  const last = rows.at(-1)
  if (last?.passage.place.address === place.address) return [...rows.slice(0, -1), { ...last, provisional }]
  return [...rows, { passage: { id: UNCONFIRMED_PASSAGE_ID, place, pointed: null, words: '' }, provisional }]
}
