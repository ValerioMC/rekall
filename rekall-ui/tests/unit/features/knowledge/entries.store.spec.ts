import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import * as api from '@/features/knowledge/api/entries.api'
import { useKnowledgeEntriesStore } from '@/features/knowledge/store/entries.store'
import { asProjectId, asProjectSectionId } from '@/model/branded'
import { entry, PROJECT } from './knowledge-fixtures'

vi.mock('@/features/knowledge/api/entries.api')

const INPUT = { sectionId: 's-1', name: 'Runbook', address: 'docs/runbook.md', environment: '', note: '', projectConnectionId: '' }

describe('the Where to find it store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    vi.mocked(api.fetchEntries).mockResolvedValue([entry('dashboard'), entry('cluster', { sectionId: asProjectSectionId('s-2') })])
  })

  it('reads a project’s entries and picks those on one page', async () => {
    const store = useKnowledgeEntriesStore()

    await store.load(PROJECT)

    expect(store.entriesOf(PROJECT).map((held) => held.name)).toEqual(['dashboard', 'cluster'])
    expect(store.entriesOnPage(PROJECT, asProjectSectionId('s-2')).map((held) => held.name)).toEqual(['cluster'])
  })

  it('reads the list again after adding, editing and deleting an entry', async () => {
    const store = useKnowledgeEntriesStore()

    await store.create(PROJECT, INPUT)
    await store.update(PROJECT, entry('dashboard').id, INPUT)
    await store.remove(PROJECT, entry('cluster').id)

    expect(api.createEntry).toHaveBeenCalledWith(PROJECT, INPUT)
    expect(api.updateEntry).toHaveBeenCalledWith('dashboard', INPUT)
    expect(api.deleteEntry).toHaveBeenCalledWith('cluster')
    expect(api.fetchEntries).toHaveBeenCalledTimes(3)
  })

  it('reads a changed project again only once it was opened here', async () => {
    const store = useKnowledgeEntriesStore()
    await store.applyEvent(asProjectId('p-2'))
    expect(api.fetchEntries).not.toHaveBeenCalled()

    await store.load(PROJECT)
    await store.applyEvent(PROJECT)

    expect(api.fetchEntries).toHaveBeenCalledTimes(2)
  })
})
