import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import * as api from '@/features/principles/api/principles.api'
import { asPrincipleId } from '@/model/branded'
import type { PrincipleRecord, PrincipleSet } from '@/features/principles/model/principles'
import { DIVIDE_ID, ERRORS_ID, GENERAL_ID, MODULES_ID, REST_ID, RUST_ID, SQL_ID, TAURI_ID, library, rust, set, topics, vegaWhole } from './principle-fixtures'

vi.mock('@/features/principles/api/principles.api')

const P2_ID = asPrincipleId('77777777-7777-4777-8777-777777777777')

describe('principleLibrary store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    vi.mocked(api.fetchPrincipleTopics).mockResolvedValue(topics)
  })

  it('loads topics and sets together and offers each language with its frameworks', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue(library)
    const store = usePrincipleLibraryStore()

    await store.load()

    expect(store.topics).toEqual(topics)
    expect(store.languages.map((entry) => entry.language.id)).toEqual([GENERAL_ID, RUST_ID, SQL_ID])
    expect(store.languages[1]?.frameworks.map((framework) => framework.id)).toEqual([REST_ID, TAURI_ID])
  })

  it('reads the library again after a session changed it', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValueOnce([rust]).mockResolvedValueOnce(library)
    const store = usePrincipleLibraryStore()

    await store.load()
    await store.load()

    expect(store.sets).toHaveLength(library.length)
  })

  it('reads the library again after a move, so both places are right', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rust])
    vi.mocked(api.updatePrinciple).mockResolvedValue({
      id: DIVIDE_ID,
      setId: TAURI_ID,
      projectId: null,
      topicId: MODULES_ID,
      title: 'Divide modules by domain',
      bodyMarkdown: 'Cut by domain.',
      updatedAt: '2026-12-23T11:00:00Z'
    })
    const store = usePrincipleLibraryStore()
    await store.load()
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue(library)

    await store.savePrinciple(RUST_ID, DIVIDE_ID, { setId: TAURI_ID })

    expect(api.updatePrinciple).toHaveBeenCalledWith(DIVIDE_ID, { setId: TAURI_ID })
    expect(store.sets).toHaveLength(library.length)
  })

  it('leaves the library as it was when a move is refused', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rust])
    vi.mocked(api.updatePrinciple).mockRejectedValue(new Error('Refused'))
    const store = usePrincipleLibraryStore()
    await store.load()

    await expect(store.savePrinciple(RUST_ID, DIVIDE_ID, { setId: TAURI_ID })).rejects.toThrow('Refused')

    expect(store.sets).toEqual([rust])
  })

  it('keeps what the server answers when a framework is created, moved and made a language', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rust])
    vi.mocked(api.createPrincipleSet).mockResolvedValue(set({ id: TAURI_ID, parentId: RUST_ID, name: 'Tauri' }))
    const store = usePrincipleLibraryStore()
    await store.load()

    await store.createSet({ name: 'Tauri', parentId: RUST_ID })
    expect(store.languages[0]?.frameworks.map((framework) => framework.name)).toEqual(['Tauri'])

    vi.mocked(api.movePrincipleSet).mockResolvedValueOnce(set({ id: TAURI_ID, parentId: null, name: 'Tauri' }))
    await store.moveSet(TAURI_ID, null)
    expect(store.languages.map((entry) => entry.language.name)).toEqual(['Rust', 'Tauri'])

    vi.mocked(api.movePrincipleSet).mockResolvedValueOnce(set({ id: TAURI_ID, parentId: RUST_ID, name: 'Tauri' }))
    await store.moveSet(TAURI_ID, RUST_ID)
    expect(store.languages).toHaveLength(1)
  })

  it('reorders topics, deletes one into another, and changes nothing when refused', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rust])
    vi.mocked(api.reorderPrincipleTopics).mockResolvedValue([topics[1]!, topics[0]!])
    const store = usePrincipleLibraryStore()
    await store.load()

    await store.reorderTopics([ERRORS_ID, MODULES_ID])
    expect(store.topics.map((topic) => topic.id)).toEqual([ERRORS_ID, MODULES_ID])

    vi.mocked(api.deletePrincipleTopic).mockRejectedValueOnce(new Error('Refused'))
    await expect(store.removeTopic(MODULES_ID, ERRORS_ID)).rejects.toThrow('Refused')
    expect(store.topics).toHaveLength(2)

    vi.mocked(api.fetchPrincipleTopics).mockResolvedValue([topics[1]!])
    await store.removeTopic(MODULES_ID, ERRORS_ID)
    expect(api.deletePrincipleTopic).toHaveBeenLastCalledWith(MODULES_ID, ERRORS_ID)
    expect(store.topics.map((topic) => topic.id)).toEqual([ERRORS_ID])
  })

  it('loads sets and updates them in place on create, edit and delete', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rust])
    const store = usePrincipleLibraryStore()

    await store.load()
    expect(store.loaded).toBe(true)
    expect(store.sets).toHaveLength(1)

    const updatedSet: PrincipleSet = { ...rust, name: 'Rust services' }
    vi.mocked(api.updatePrincipleSet).mockResolvedValue(updatedSet)
    await store.updateSet(RUST_ID, { name: 'Rust services' })
    expect(store.setById(RUST_ID)?.name).toBe('Rust services')

    const createdRecord: PrincipleRecord = {
      id: P2_ID,
      setId: RUST_ID,
      projectId: null,
      topicId: MODULES_ID,
      title: 'How to handle errors',
      bodyMarkdown: 'Return Result.',
      updatedAt: '2026-12-23T11:00:00Z'
    }
    vi.mocked(api.createSetPrinciple).mockResolvedValue(createdRecord)
    await store.createPrinciple(RUST_ID, { title: 'How to handle errors', bodyMarkdown: 'Return Result.' })
    expect(store.setById(RUST_ID)?.principles.map((p) => p.title)).toEqual([
      'Divide modules by domain',
      'Return errors as values',
      'How to handle errors'
    ])
    expect(store.setById(RUST_ID)?.principles[2]?.usedBy).toEqual([
      vegaWhole
    ])

    const editedRecord: PrincipleRecord = { ...createdRecord, bodyMarkdown: 'Return RekallError.' }
    vi.mocked(api.updatePrinciple).mockResolvedValue(editedRecord)
    await store.savePrinciple(RUST_ID, P2_ID, { title: 'How to handle errors', bodyMarkdown: 'Return RekallError.' })
    expect(store.setById(RUST_ID)?.principles[2]?.bodyMarkdown).toBe('Return RekallError.')

    vi.mocked(api.deletePrinciple).mockResolvedValue()
    await store.removePrinciple(RUST_ID, P2_ID)
    expect(store.setById(RUST_ID)?.principles).toHaveLength(2)

    vi.mocked(api.deletePrincipleSet).mockResolvedValue()
    await store.removeSet(RUST_ID)
    expect(store.sets).toEqual([])
  })
})
