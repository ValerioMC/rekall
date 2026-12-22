import { describe, expect, it } from 'vitest'
import { isTalkMessage, saidPassages, talkMessage } from '@/features/talk/lib/talk-message'
import type { Passage, TalkPlace } from '@/features/talk/model/talk'

const WRAPUP: TalkPlace = { title: 'RV-298 · Wrapup', context: 'VFORGE / Rekall vR', anchor: 'task:RV-298', address: '/task/t-298/wrapup' }
const REVIEW: TalkPlace = { title: 'Review', context: null, anchor: null, address: '/review' }

function passage(place: TalkPlace, words: string, pointed: Passage['pointed'] = null): Passage {
  return { id: `${place.address}-${words}`, place, pointed, words }
}

describe('the message of a talk', () => {
  it('writes each passage with its screen, and leaves out what a screen does not have', () => {
    expect(talkMessage([passage(WRAPUP, 'This list is too long.'), passage(REVIEW, 'Here I want the same summary.')])).toBe(
      `[Talk]

At: RV-298 · Wrapup (VFORGE / Rekall vR)
Anchor: task:RV-298
Address: /task/t-298/wrapup
Said: This list is too long.

At: Review
Address: /review
Said: Here I want the same summary.`
    )
  })

  it('names what was pointed at, with or without words, a test id or text', () => {
    const list = passage(REVIEW, 'this one', { label: 'Pieces', tag: 'ul', testId: 'pieces', text: 'Store Panel' })
    const key = passage(REVIEW, '', { label: 'Accept', tag: 'button', testId: null, text: null })

    expect(talkMessage([list, key])).toBe(
      `[Talk]

At: Review
Address: /review
Pointed at: "Pieces" (ul, pieces)
Text: "Store Panel"
Said: this one

At: Review
Address: /review
Pointed at: "Accept" (button)`
    )
  })

  it('is empty when nothing was said or pointed at', () => {
    expect(talkMessage([])).toBe('')
    expect(talkMessage([passage(REVIEW, '  ')])).toBe('')
  })

  it('reads back the passages it wrote, words over several lines included', () => {
    const list = { label: 'Pieces', tag: 'ul', testId: 'pieces', text: 'Store "Panel"' }
    const key = { label: 'Accept (all)', tag: 'button', testId: null, text: null }
    const passages = [passage(WRAPUP, 'Too long.\n\nOnly what changed.', list), passage(REVIEW, '', key), passage(REVIEW, 'Same here.')]
    const message = talkMessage(passages)

    expect(isTalkMessage(message)).toBe(true)
    expect(saidPassages(message)).toEqual(passages.map(({ place, pointed, words }) => ({ place, pointed, words })))
  })
})
