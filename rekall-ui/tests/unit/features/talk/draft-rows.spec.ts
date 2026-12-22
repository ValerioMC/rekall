import { describe, expect, it } from 'vitest'
import { draftRows } from '@/features/talk/lib/draft-rows'
import { addWords } from '@/features/talk/lib/passages'
import type { TalkPlace } from '@/features/talk/model/talk'

const WRAPUP: TalkPlace = { title: 'RV-298 · Wrapup', context: null, anchor: 'task:RV-298', address: '/task/t-298/wrapup' }
const REVIEW: TalkPlace = { title: 'Review', context: null, anchor: null, address: '/review' }

describe('the rows of a draft', () => {
  const draft = addWords([], WRAPUP, 'too long')

  it('shows provisional words after the last passage while the person stays on its screen', () => {
    expect(draftRows(draft, WRAPUP, 'only what')).toEqual([{ passage: draft[0], provisional: 'only what' }])
  })

  it('gives them a row of their own on another screen', () => {
    const rows = draftRows(draft, REVIEW, 'here')

    expect(rows.map(({ passage, provisional }) => [passage.place.title, passage.words, provisional])).toEqual([
      ['RV-298 · Wrapup', 'too long', ''],
      ['Review', '', 'here']
    ])
  })
})
