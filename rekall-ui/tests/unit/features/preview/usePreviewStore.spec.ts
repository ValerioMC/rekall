import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import * as previewApi from '@/features/preview/api/preview.api'
import { usePreviewStore } from '@/features/preview/store/usePreviewStore'
import type { PreviewSession } from '@/features/preview/model/preview'
import { asProjectId, asTaskId } from '@/model/branded'
import { installStorage } from '../../support/memoryStorage'

vi.mock('@/features/preview/api/preview.api', () => ({
  fetchPreviews: vi.fn(),
  fetchTaskPreview: vi.fn(),
  startTaskPreview: vi.fn(),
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
    targetUrl: 'http://localhost:5173',
    proxyUrl: 'http://127.0.0.1:54321',
    startedAt: '2026-12-17T00:00:00Z',
    commentsSent: 0,
    ...overrides
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  installStorage()
  vi.clearAllMocks()
})

describe('usePreviewStore', () => {
  it('starts a preview, stores it by task, and remembers the target URL per project', async () => {
    const session = makeSession({ targetUrl: 'http://localhost:3000' })
    vi.mocked(previewApi.startTaskPreview).mockResolvedValue(session)

    const store = usePreviewStore()
    expect(store.lastTargetUrl(PROJECT_ID)).toBe('http://localhost:5173')

    const started = await store.start(TASK_ID, PROJECT_ID, '  http://localhost:3000  ')

    expect(previewApi.startTaskPreview).toHaveBeenCalledWith(TASK_ID, 'http://localhost:3000')
    expect(started).toEqual(session)
    expect(store.forTask(TASK_ID)).toEqual(session)
    expect(store.lastTargetUrl(PROJECT_ID)).toBe('http://localhost:3000')
  })

  it('stops a preview and clears it from state', async () => {
    const session = makeSession()
    vi.mocked(previewApi.startTaskPreview).mockResolvedValue(session)
    vi.mocked(previewApi.stopTaskPreview).mockResolvedValue(undefined)

    const store = usePreviewStore()
    await store.start(TASK_ID, PROJECT_ID, session.targetUrl)
    expect(store.forTask(TASK_ID)).not.toBeNull()

    await store.stop(TASK_ID)

    expect(previewApi.stopTaskPreview).toHaveBeenCalledWith(TASK_ID)
    expect(store.forTask(TASK_ID)).toBeNull()
  })

  it('applies started, updated, and stopped SSE events', () => {
    const store = usePreviewStore()
    const started = makeSession({ commentsSent: 0 })
    const updated = makeSession({ commentsSent: 3 })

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
    expect(store.forTask(TASK_ID)?.commentsSent).toBe(3)

    store.applyStreamEvent({
      action: 'stopped',
      taskId: TASK_ID,
      projectId: PROJECT_ID,
      preview: null
    })
    expect(store.forTask(TASK_ID)).toBeNull()
  })
})
