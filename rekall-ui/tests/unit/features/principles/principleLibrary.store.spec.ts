import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import * as api from '@/features/principles/api/principles.api'
import { asPrincipleId, asPrincipleSetId, asProjectId } from '@/model/branded'
import type { PrincipleRecord, PrincipleSet } from '@/features/principles/model/principles'

vi.mock('@/features/principles/api/principles.api')

const SET_ID = asPrincipleSetId('11111111-1111-4111-8111-111111111111')
const P1_ID = asPrincipleId('22222222-2222-4222-8222-222222222222')
const P2_ID = asPrincipleId('33333333-3333-4333-8333-333333333333')
const VEGA_ID = asProjectId('44444444-4444-4444-8444-444444444444')

const rustSet: PrincipleSet = {
  id: SET_ID,
  name: 'Rust application',
  description: 'How Rust services are written.',
  principles: [
    {
      id: P1_ID,
      title: 'How to divide modules',
      bodyMarkdown: 'Cut by domain.',
      updatedAt: '2026-12-23T10:00:00Z',
      usedBy: [{ projectId: VEGA_ID, projectTitle: 'Vega', adoptsSet: true }]
    }
  ],
  usedBy: [{ projectId: VEGA_ID, projectTitle: 'Vega', adoptsSet: true }]
}

describe('principleLibrary store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('loads sets and updates them in place on create, edit and delete', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rustSet])
    const store = usePrincipleLibraryStore()

    await store.load()
    expect(store.loaded).toBe(true)
    expect(store.sets).toHaveLength(1)

    const updatedSet: PrincipleSet = { ...rustSet, name: 'Rust services' }
    vi.mocked(api.updatePrincipleSet).mockResolvedValue(updatedSet)
    await store.updateSet(SET_ID, { name: 'Rust services' })
    expect(store.setById(SET_ID)?.name).toBe('Rust services')

    const createdRecord: PrincipleRecord = {
      id: P2_ID,
      setId: SET_ID,
      projectId: null,
      title: 'How to handle errors',
      bodyMarkdown: 'Return Result.',
      updatedAt: '2026-12-23T11:00:00Z'
    }
    vi.mocked(api.createSetPrinciple).mockResolvedValue(createdRecord)
    await store.createPrinciple(SET_ID, { title: 'How to handle errors', bodyMarkdown: 'Return Result.' })
    expect(store.setById(SET_ID)?.principles.map((p) => p.title)).toEqual([
      'How to divide modules',
      'How to handle errors'
    ])
    expect(store.setById(SET_ID)?.principles[1]?.usedBy).toEqual([
      { projectId: VEGA_ID, projectTitle: 'Vega', adoptsSet: true }
    ])

    const editedRecord: PrincipleRecord = { ...createdRecord, bodyMarkdown: 'Return RekallError.' }
    vi.mocked(api.updatePrinciple).mockResolvedValue(editedRecord)
    await store.savePrinciple(SET_ID, P2_ID, { title: 'How to handle errors', bodyMarkdown: 'Return RekallError.' })
    expect(store.setById(SET_ID)?.principles[1]?.bodyMarkdown).toBe('Return RekallError.')

    vi.mocked(api.deletePrinciple).mockResolvedValue()
    await store.removePrinciple(SET_ID, P2_ID)
    expect(store.setById(SET_ID)?.principles).toHaveLength(1)

    vi.mocked(api.deletePrincipleSet).mockResolvedValue()
    await store.removeSet(SET_ID)
    expect(store.sets).toEqual([])
  })
})
