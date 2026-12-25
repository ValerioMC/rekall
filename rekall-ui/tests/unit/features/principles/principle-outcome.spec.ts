import { describe, expect, it } from 'vitest'
import { outcomeOf, reachOf, savedSince } from '@/features/principles/lib/principle-outcome'
import type { PrincipleChoiceInput } from '@/features/principles/model/principles'
import { asPrincipleId } from '@/model/branded'
import { DIVIDE_ID, ERRORS_ID, MODULES_ID, RUST_ID, SHELL_ID, VALUES_ID, principle, rust, set, topics, vegaWhole } from './principle-fixtures'

const STARTED = '2026-12-24T10:00:00Z'
const LATER = '2026-12-24T10:20:00.500Z'
const OWN_ID = asPrincipleId('77777777-7777-4777-8777-777777777777')
const nothing: PrincipleChoiceInput = { setIds: [], principleIds: [], leftOutIds: [] }

const fresh = principle({ id: SHELL_ID, title: 'Fresh', topicId: ERRORS_ID, createdAt: '2026-12-24T10:05:00Z', updatedAt: '2026-12-24T10:05:00Z' })
const rewritten = principle({ title: 'Rewritten', updatedAt: LATER, usedBy: [vegaWhole] })
const untouched = principle({ id: VALUES_ID, title: 'Untouched' })
const held = set({ principles: [untouched, fresh, rewritten] })
const own = {
  id: OWN_ID,
  topicId: MODULES_ID,
  topic: 'Modules',
  title: 'Own',
  bodyMarkdown: '',
  createdAt: '2026-12-24T10:10:00Z',
  updatedAt: '2026-12-24T10:10:00Z'
}

describe('what a principle discussion saved', () => {
  it('lists the library and the project itself since the session started, the newest first', () => {
    const saved = savedSince(STARTED, { sets: [held], topics, own: [own] })

    expect(saved.map(({ title, topic, setId, rewritten: again }) => ({ title, topic, setId, again }))).toEqual([
      { title: 'Rewritten', topic: 'Modules', setId: RUST_ID, again: true },
      { title: 'Own', topic: 'Modules', setId: null, again: false },
      { title: 'Fresh', topic: 'Errors', setId: RUST_ID, again: false }
    ])
  })

  it('is nothing before the session has written', () => {
    expect(savedSince(STARTED, { sets: [set({ principles: [untouched] })], topics, own: [] })).toEqual([])
  })
})

describe('whether what was saved reaches the project', () => {
  it('tells a set followed whole from one left out in part', () => {
    const whole = { ...nothing, setIds: [RUST_ID], leftOutIds: [VALUES_ID] }

    expect(reachOf(whole, rust, DIVIDE_ID)).toEqual({ kind: 'followed', count: 1 })
    expect(reachOf(whole, rust, VALUES_ID)).toEqual({ kind: 'left-out' })
  })

  it('tells a picked principle from a set the project picks others from, and from one it does not use', () => {
    const picks = { ...nothing, principleIds: [DIVIDE_ID] }

    expect(reachOf(picks, rust, DIVIDE_ID)).toEqual({ kind: 'picked' })
    expect(reachOf(picks, rust, VALUES_ID)).toEqual({ kind: 'unfollowed', picks: true })
    expect(reachOf(nothing, rust, VALUES_ID)).toEqual({ kind: 'unfollowed', picks: false })
  })

  it('names who receives a rewritten principle, and nobody for a new one', () => {
    const [again, , first] = savedSince(STARTED, { sets: [held], topics, own: [own] })

    expect(outcomeOf(again!, [held], nothing).receivers.map((line) => line.projectTitle)).toEqual(['Vega'])
    expect(outcomeOf(first!, [held], nothing).receivers).toEqual([])
  })

  it('needs no following when the principle is the project’s own', () => {
    const [saved] = savedSince(STARTED, { sets: [], topics, own: [own] })

    expect(outcomeOf(saved!, [held], nothing)).toMatchObject({ set: null, reach: { kind: 'own' } })
  })
})
