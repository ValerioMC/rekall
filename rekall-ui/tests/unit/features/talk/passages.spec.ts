import { describe, expect, it } from 'vitest'
import { addPointed, addWords, editWords, removePassage, withoutSent } from '@/features/talk/lib/passages'
import type { PointedElement, TalkPlace } from '@/features/talk/model/talk'

const WRAPUP: TalkPlace = { title: 'RV-298 · Wrapup', context: 'VFORGE / Rekall vR', anchor: 'task:RV-298', address: '/task/t-298/wrapup' }
const REVIEW: TalkPlace = { title: 'Review', context: null, anchor: null, address: '/review' }
const LIST: PointedElement = { label: 'Pieces', tag: 'ul', testId: 'pieces', text: 'Store Panel' }
const KEY: PointedElement = { label: 'Accept', tag: 'button', testId: null, text: 'Accept' }

describe('the passages of a draft', () => {
  it('joins words said on the same screen with one space', () => {
    const passages = addWords(addWords([], WRAPUP, ' This list '), WRAPUP, 'is too long. ')

    expect(passages.map(({ words }) => words)).toEqual(['This list is too long.'])
  })

  it('starts a new passage on another screen, and again on the way back', () => {
    const passages = [WRAPUP, REVIEW, WRAPUP].reduce((draft, place) => addWords(draft, place, 'here'), addWords([], WRAPUP, 'first'))

    expect(passages.map(({ place, words }) => [place.address, words])).toEqual([
      ['/task/t-298/wrapup', 'first here'],
      ['/review', 'here'],
      ['/task/t-298/wrapup', 'here']
    ])
  })

  it('ignores blank words', () => {
    expect(addWords([], WRAPUP, '  \n')).toEqual([])
  })

  it('starts a passage at what was pointed at and joins the next words to it', () => {
    const passages = addWords(addPointed(addWords([], WRAPUP, 'too long'), WRAPUP, LIST), WRAPUP, 'this one')

    expect(passages.map(({ pointed, words }) => [pointed, words])).toEqual([
      [null, 'too long'],
      [LIST, 'this one']
    ])
  })

  it('replaces a pick nothing was said about, with the screen it was made on', () => {
    const passages = addPointed(addPointed([], WRAPUP, LIST), REVIEW, KEY)

    expect(passages.map(({ place, pointed }) => [place, pointed])).toEqual([[REVIEW, KEY]])
  })

  it('edits and removes a passage by its id', () => {
    const draft = addWords(addWords([], WRAPUP, 'first'), REVIEW, 'second')
    const [first, second] = draft

    expect(editWords(draft, second!.id, 'changed').map(({ words }) => words)).toEqual(['first', 'changed'])
    expect(removePassage(draft, first!.id)).toEqual([second])
  })

  it('keeps only the words that joined a passage after it was sent, without its pick', () => {
    const sent = addWords(addPointed(addWords([], REVIEW, 'first'), WRAPUP, LIST), WRAPUP, 'this one')
    const since = addWords(sent, WRAPUP, 'and that')

    expect(withoutSent(sent, sent)).toEqual([])
    expect(withoutSent(since, sent).map(({ pointed, words }) => [pointed, words])).toEqual([[null, 'and that']])
  })

  it('keeps a passage whose words were changed while it was being sent', () => {
    const sent = addWords([], REVIEW, 'the same summary')
    const since = editWords(sent, sent[0]!.id, 'another summary')

    expect(withoutSent(since, sent)).toEqual(since)
  })
})
