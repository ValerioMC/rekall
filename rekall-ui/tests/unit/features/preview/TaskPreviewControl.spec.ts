import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import TaskPreviewControl from '@/features/preview/components/TaskPreviewControl.vue'
import { stopTaskPreview } from '@/features/preview/api/preview.api'
import { usePreviewStore } from '@/features/preview/store/usePreviewStore'
import type { Task } from '@/features/catalog/model/catalog'
import type { PreviewSession } from '@/features/preview/model/preview'
import { asProjectId, asTaskId } from '@/model/branded'

vi.mock('@/features/preview/api/preview.api', () => ({ stopTaskPreview: vi.fn() }))

const TASK_ID = asTaskId('11111111-1111-4111-8111-111111111111')
const PROJECT_ID = asProjectId('22222222-2222-4222-8222-222222222222')
const SESSION: PreviewSession = {
  id: '33333333-3333-4333-8333-333333333333',
  taskId: TASK_ID,
  projectId: PROJECT_ID,
  taskCode: 'RV-313',
  revision: '44444444-4444-4444-8444-444444444444',
  browserUrl: 'http://127.0.0.1:54321',
  startedAt: '2026-12-17T00:00:00Z',
  commentsSent: 4
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: TASK_ID,
    projectId: PROJECT_ID,
    kind: 'TASK',
    projectLivePreview: true,
    ...overrides
  } as Task
}

function receivePublication(): void {
  usePreviewStore().applyStreamEvent({ action: 'started', taskId: TASK_ID, projectId: PROJECT_ID, preview: SESSION })
}

let wrapper: VueWrapper | null = null

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  delete window.rekallDesktop
})

describe('TaskPreviewControl', () => {
  it('offers no URL form before publication', () => {
    wrapper = mount(TaskPreviewControl, { props: { task: makeTask() } })

    expect(wrapper.find('[data-testid="task-preview-control"]').exists()).toBe(false)
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('hides the control for epics', () => {
    receivePublication()
    wrapper = mount(TaskPreviewControl, { props: { task: makeTask({ kind: 'EPIC' }) } })

    expect(wrapper.find('[data-testid="task-preview-control"]').exists()).toBe(false)
  })

  it('reveals the browser link on publication and removes it on stop', async () => {
    vi.mocked(stopTaskPreview).mockResolvedValue(undefined)
    wrapper = mount(TaskPreviewControl, { props: { task: makeTask() } })

    receivePublication()
    await flushPromises()

    const link = wrapper.get('[data-testid="open-preview-link"]')
    expect(link.text()).toContain('Open mockup')
    expect(link.attributes('href')).toBe(SESSION.browserUrl)
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toContain('noopener')
    expect(wrapper.get('[data-testid="preview-comment-count"]').text()).toContain('4')

    await wrapper.get('button[aria-label="Stop mockup review"]').trigger('click')
    await flushPromises()

    expect(stopTaskPreview).toHaveBeenCalledWith(TASK_ID)
    expect(wrapper.find('[data-testid="open-preview-link"]').exists()).toBe(false)
  })

  it('uses the native opener on Desktop', async () => {
    const openExternalLink = vi.fn().mockResolvedValue(undefined)
    window.rekallDesktop = { openExternalLink, pickFolder: vi.fn() }
    receivePublication()
    wrapper = mount(TaskPreviewControl, { props: { task: makeTask() } })

    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    wrapper.get('a').element.dispatchEvent(click)

    expect(click.defaultPrevented).toBe(true)
    expect(openExternalLink).toHaveBeenCalledWith(SESSION.browserUrl)
  })
})
