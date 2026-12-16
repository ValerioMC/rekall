import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import TaskPreviewControl from '@/features/preview/components/TaskPreviewControl.vue'
import { usePreviewStore } from '@/features/preview/store/usePreviewStore'
import { useToastStore } from '@/stores/toast.store'
import type { Task } from '@/features/catalog/model/catalog'
import type { PreviewSession } from '@/features/preview/model/preview'
import { asProjectId, asTaskId } from '@/model/branded'
import { installStorage } from '../../support/memoryStorage'

const TASK_ID = asTaskId('11111111-1111-4111-8111-111111111111')
const PROJECT_ID = asProjectId('22222222-2222-4222-8222-222222222222')

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: TASK_ID,
    projectId: PROJECT_ID,
    kind: 'TASK',
    projectLivePreview: false,
    ...overrides
  } as unknown as Task
}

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

let wrapper: VueWrapper | null = null

beforeEach(() => {
  setActivePinia(createPinia())
  installStorage()
  vi.restoreAllMocks()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('TaskPreviewControl', () => {
  it('stays hidden when projectLivePreview is false and no preview is active', () => {
    wrapper = mount(TaskPreviewControl, { props: { task: makeTask({ projectLivePreview: false }) } })

    expect(wrapper.find('[data-testid="task-preview-control"]').exists()).toBe(false)
  })

  it('stays hidden for epics even when projectLivePreview is true', () => {
    wrapper = mount(TaskPreviewControl, {
      props: { task: makeTask({ kind: 'EPIC', projectLivePreview: true }) }
    })

    expect(wrapper.find('[data-testid="task-preview-control"]').exists()).toBe(false)
  })

  it('shows the Live preview trigger, starts on submit, and opens the proxy URL in a new tab', async () => {
    const store = usePreviewStore()
    const session = makeSession({ targetUrl: 'http://localhost:4321' })
    const startSpy = vi.spyOn(store, 'start').mockResolvedValue(session)
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null)

    wrapper = mount(TaskPreviewControl, { props: { task: makeTask({ projectLivePreview: true }) } })

    await wrapper.get('[data-testid="start-preview-trigger"]').trigger('click')
    const input = wrapper.get('[data-testid="start-preview-url-input"]')
    expect((input.element as HTMLInputElement).value).toBe('http://localhost:5173')

    await input.setValue('http://localhost:4321')
    await wrapper.get('[data-testid="start-preview-popover"]').trigger('submit')
    await flushPromises()

    expect(startSpy).toHaveBeenCalledWith(TASK_ID, PROJECT_ID, 'http://localhost:4321')
    expect(openSpy).toHaveBeenCalledWith(session.proxyUrl, '_blank', 'noopener,noreferrer')
    expect(wrapper.find('[data-testid="start-preview-popover"]').exists()).toBe(false)
  })

  it('shows a toast error when starting a preview fails', async () => {
    const store = usePreviewStore()
    vi.spyOn(store, 'start').mockRejectedValue(new Error('Preview target must be a loopback URL'))

    wrapper = mount(TaskPreviewControl, { props: { task: makeTask({ projectLivePreview: true }) } })

    await wrapper.get('[data-testid="start-preview-trigger"]').trigger('click')
    await wrapper.get('[data-testid="start-preview-popover"]').trigger('submit')
    await flushPromises()

    expect(useToastStore().toasts.map((t) => t.message)).toEqual([expect.stringContaining('loopback')])
  })

  it('shows Open preview external link, comment badge, and Stop button when a preview is active', async () => {
    const store = usePreviewStore()
    const session = makeSession({ commentsSent: 4 })
    store.applyStreamEvent({
      action: 'updated',
      taskId: TASK_ID,
      projectId: PROJECT_ID,
      preview: session
    })
    const stopSpy = vi.spyOn(store, 'stop').mockResolvedValue(undefined)

    wrapper = mount(TaskPreviewControl, { props: { task: makeTask({ projectLivePreview: false }) } })

    const link = wrapper.get('[data-testid="open-preview-link"]')
    expect(link.attributes('href')).toBe(session.proxyUrl)
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toContain('noopener')
    expect(wrapper.get('[data-testid="preview-comment-count"]').text()).toBe('4')

    await wrapper.get('[data-testid="stop-preview-button"]').trigger('click')
    await flushPromises()

    expect(stopSpy).toHaveBeenCalledWith(TASK_ID)
  })
})
