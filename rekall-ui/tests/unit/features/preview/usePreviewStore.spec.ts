import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import * as previewApi from '@/features/preview/api/preview.api'
import { usePreviewStore } from '@/features/preview/store/usePreviewStore'
import type { PreviewSession } from '@/features/preview/model/preview'
import { asProjectId, asTaskId } from '@/model/branded'

vi.mock('@/features/preview/api/preview.api', () => ({
  fetchPreviews: vi.fn(),
  stopTaskPreview: vi.fn()
}))

const TASK_ID = asTaskId('11111111-1111-4111-8111-111111111111')
const PROJECT_ID = asProjectId('22222222-2222-4222-8222-222222222222')

function makeSession(overrides: Partial<PreviewSession> = {}): PreviewSession {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    taskId: TASK_ID,
    projectId: PROJECT_ID,
    taskCode: 'RV-311',
    revision: '44444444-4444-4444-8444-444444444444',
    browserUrl: 'http://127.0.0.1:54321',
    startedAt: '2026-12-17T00:00:00Z',
    commentsSent: 0,
    ...overrides
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
})

describe('usePreviewStore', () => {
  it('loads published mockups by task', async () => {
    const session = makeSession()
    vi.mocked(previewApi.fetchPreviews).mockResolvedValue([session])

    const store = usePreviewStore()
    await store.loadAll()

    expect(store.forTask(TASK_ID)).toEqual(session)
  })

  it('does not replace a publication event with an older list response', async () => {
    const session = makeSession()
    let respond: (sessions: PreviewSession[]) => void = () => undefined
    vi.mocked(previewApi.fetchPreviews)
      .mockImplementationOnce(() => new Promise(resolve => { respond = resolve }))
      .mockResolvedValueOnce([session])

    const store = usePreviewStore()
    const loading = store.loadAll()
    store.applyStreamEvent({ action: 'started', taskId: TASK_ID, projectId: PROJECT_ID, preview: session })
    respond([])
    await loading

    expect(store.forTask(TASK_ID)).toEqual(session)
  })

  it('stops a preview and clears it from state', async () => {
    const session = makeSession()
    vi.mocked(previewApi.fetchPreviews).mockResolvedValue([session])
    vi.mocked(previewApi.stopTaskPreview).mockResolvedValue(undefined)

    const store = usePreviewStore()
    await store.loadAll()
    expect(store.forTask(TASK_ID)).not.toBeNull()

    await store.stop(TASK_ID)

    expect(previewApi.stopTaskPreview).toHaveBeenCalledWith(TASK_ID)
    expect(store.forTask(TASK_ID)).toBeNull()
  })

  it('applies started, updated, and stopped SSE events', () => {
    const store = usePreviewStore()
    const started = makeSession({ commentsSent: 0 })
    const updated = makeSession({ revision: '55555555-5555-4555-8555-555555555555', commentsSent: 3 })

    store.applyStreamEvent({
      action: 'started',
      taskId: TASK_ID,
      projectId: PROJECT_ID,
      preview: started
    })
    expect(store.forTask(TASK_ID)).toEqual(started)

    store.applyStreamEvent({
      action: 'updated',
      taskId: TASK_ID,
      projectId: PROJECT_ID,
      preview: updated
    })
    expect(store.forTask(TASK_ID)).toEqual(updated)

    store.applyStreamEvent({
      action: 'stopped',
      taskId: TASK_ID,
      projectId: PROJECT_ID,
      preview: null
    })
    expect(store.forTask(TASK_ID)).toBeNull()
  })
})
