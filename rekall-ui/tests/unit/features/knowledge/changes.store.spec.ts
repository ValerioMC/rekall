import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError } from '@/api/client'
import * as changesApi from '@/features/knowledge/api/changes.api'
import * as versionsApi from '@/features/knowledge/api/versions.api'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { asKnowledgeVersionId, asProjectId } from '@/model/branded'
import { pageRewrite, PROJECT, settled } from './knowledge-fixtures'

vi.mock('@/features/knowledge/api/changes.api')
vi.mock('@/features/knowledge/api/versions.api')

const change = pageRewrite('c-1', 'Setup')

beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [change], settled: [] })
  vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([{ projectId: PROJECT, count: 3 }, { projectId: asProjectId('p-2'), count: 1 }])
})

describe('the knowledge changes store', () => {
  it('counts what waits on each project and across them', async () => {
    const store = useKnowledgeChangesStore()

    await store.loadCounts()

    expect(store.pendingCountOf(PROJECT)).toBe(3)
    expect(store.total).toBe(4)
    expect(store.waitingProjects).toEqual([PROJECT, 'p-2'])
  })

  it('takes a project’s count from its list once it is read', async () => {
    const store = useKnowledgeChangesStore()
    await store.loadCounts()

    await store.load(PROJECT)

    expect(store.changesOf(PROJECT)?.pending).toEqual([change])
    expect(store.pendingCountOf(PROJECT)).toBe(1)
  })

  it.each(['accept', 'reject'] as const)('reads the list again after a change is decided: %s', async (decision) => {
    const store = useKnowledgeChangesStore()
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [], settled: [settled('c-1')] })

    await store.decide(change, decision)

    expect(changesApi.decideChange).toHaveBeenCalledWith('c-1', decision)
    expect(store.pendingCountOf(PROJECT)).toBe(0)
    expect(store.changesOf(PROJECT)?.settled).toHaveLength(1)
  })

  it('passes a refusal on, with the list read again so the change shows as it stands', async () => {
    const store = useKnowledgeChangesStore()
    vi.mocked(changesApi.decideChange).mockRejectedValue(new ApiError(409, 'This change is out of date.', ''))
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [{ ...change, stale: true }], settled: [] })

    await expect(store.decide(change, 'accept')).rejects.toThrow('out of date')

    expect(store.changesOf(PROJECT)?.pending[0]?.stale).toBe(true)
  })

  it('decides every waiting change of a project at once', async () => {
    const store = useKnowledgeChangesStore()

    await store.decideAll(PROJECT, 'reject')

    expect(changesApi.decideAllChanges).toHaveBeenCalledWith(PROJECT, 'reject')
    expect(changesApi.fetchChanges).toHaveBeenCalledWith(PROJECT)
  })

  it('restores what a removal took and reads the list again', async () => {
    const store = useKnowledgeChangesStore()

    await store.restore(PROJECT, asKnowledgeVersionId('v-1'))

    expect(versionsApi.restoreVersion).toHaveBeenCalledWith('v-1')
    expect(changesApi.fetchChanges).toHaveBeenCalledWith(PROJECT)
  })

  it('refreshes only the lists that were opened', async () => {
    const store = useKnowledgeChangesStore()

    await store.refresh(PROJECT)
    expect(changesApi.fetchChanges).not.toHaveBeenCalled()

    await store.load(PROJECT)
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [change, pageRewrite('c-2', 'Deployment')], settled: [] })
    await store.refresh(PROJECT)

    expect(store.pendingCountOf(PROJECT)).toBe(2)
  })
})
