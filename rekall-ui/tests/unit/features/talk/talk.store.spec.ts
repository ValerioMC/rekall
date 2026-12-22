import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTalkStore } from '@/features/talk/store/talk.store'
import type { TalkPlace } from '@/features/talk/model/talk'
import { asTaskId } from '@/model/branded'

const REVIEW: TalkPlace = { title: 'Review', context: null, anchor: null, address: '/review' }
const FIRST = asTaskId('t-340')
const SECOND = asTaskId('t-341')

describe('the talk store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  function draftWords(): string[] {
    return useTalkStore().draft.map(({ words }) => words)
  }

  it('keeps a draft per task while another task is talked about', () => {
    const talk = useTalkStore()
    talk.open(FIRST)
    talk.hear(REVIEW, 'for the first')
    talk.open(SECOND)
    expect(draftWords()).toEqual([])

    talk.hear(REVIEW, 'for the second')
    talk.close()
    talk.open(FIRST)

    expect(draftWords()).toEqual(['for the first'])
  })

  it('clears what was sent from the named task only', () => {
    const talk = useTalkStore()
    talk.open(FIRST)
    talk.hear(REVIEW, 'for the first')
    const sent = talk.draft
    talk.open(SECOND)
    talk.hear(REVIEW, 'for the second')

    talk.clearSent(FIRST, sent)

    expect(draftWords()).toEqual(['for the second'])
    talk.open(FIRST)
    expect(draftWords()).toEqual([])
  })

  it('files late words under the task they were said for', () => {
    const talk = useTalkStore()
    talk.open(FIRST)
    talk.open(SECOND)

    talk.hear(REVIEW, 'last words', FIRST)

    expect(draftWords()).toEqual([])
    talk.open(FIRST)
    expect(draftWords()).toEqual(['last words'])
  })

  it('can send once something was said or pointed at', () => {
    const talk = useTalkStore()
    talk.open(FIRST)
    expect(talk.canSend).toBe(false)

    talk.point(REVIEW, { label: 'Accept', tag: 'button', testId: null, text: null })

    expect(talk.canSend).toBe(true)
  })

  it('hears nothing while no talk is open', () => {
    const talk = useTalkStore()

    talk.hear(REVIEW, 'lost')
    talk.open(FIRST)

    expect(draftWords()).toEqual([])
  })
})
