import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { flushPromises, mount } from '@vue/test-utils'
import DescriptionPane from '@/features/catalog/components/DescriptionPane.vue'
import AppModeToggle from '@/components/ui/AppModeToggle.vue'
import * as sectionsApi from '@/features/project/api/project-sections.api'
import * as componentsApi from '@/features/project/api/project-components.api'
import { useConsoleStore } from '@/stores/console.store'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStepState } from '@/features/steps/model/task-step'
import type { ProjectComponent } from '@/features/project/model/project-component'
import { asProjectSectionId, asSectionContextId, type ProjectComponentId, type ProjectId, type TaskId } from '@/model/branded'
import { installStorage } from '../../support/memoryStorage'
import { saveVoiceSelection } from '@/features/voice/lib/voice-storage'

const startVoiceSessionMock = vi.fn()
const finishVoiceSessionMock = vi.fn()

vi.mock('@/features/voice/api/voice.api', () => ({
  startVoiceSession: (...args: unknown[]) => startVoiceSessionMock(...args),
  transcribeVoiceChunk: vi.fn(),
  finishVoiceSession: (...args: unknown[]) => finishVoiceSessionMock(...args),
  cancelVoiceSession: vi.fn().mockResolvedValue(undefined)
}))
vi.mock('@/features/voice/lib/voice-recorder', () => ({
  isVoiceCaptureSupported: () => true,
  createBrowserVoiceRecorder: () => ({
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockReturnValue(null),
    abort: vi.fn()
  })
}))

/** The size chip measures on its own; here it only has to not reach the network. */
vi.mock('@/features/context/api/context.api', () => ({
  fetchContextSize: vi.fn(async () => ({ characters: 3500, estimatedTokens: 1000, parts: [] }))
}))

vi.mock('@/features/project/api/project-components.api')
vi.mock('@/features/project/api/project-sections.api', () => ({
  fetchProjectSections: vi.fn(),
  fetchSectionContexts: vi.fn()
}))
vi.mock('@/features/feedback/api/feedback.api', () => ({ fetchFeedback: vi.fn(async () => []) }))

/**
 * The description's own review bar, shown only while the task has no checklist. It has to give
 * the same OPEN -> RUNNING -> CLAIMED -> DONE affordances a step does: while a session is on a
 * stepless task the bar still offers Accept, because otherwise the running state has no console
 * exit and the wrapup path is the only way forward.
 */
const rekall = 'p1' as ProjectId
const taskId = 't1' as TaskId

function makeTask(reviewState: TaskStepState, wrapup: Partial<Task> = {}): Task {
  return {
    id: taskId,
    code: 'AI-1',
    label: 'application-improvements',
    title: 'Application improvements',
    status: 'IN_PROGRESS',
    description: null,
    projectId: rekall,
    projectLabel: 'rekall',
    projectTitle: 'Rekall',
    companyName: 'vforge',
    projectRepoFolder: null, projectLivePreview: false,
    documentCount: 0,
    stepCount: 0,
    stepsDone: 0, draftStepCount: 0,
    hasWrapup: false,
    reviewState,
    reviewActive: true,
    claimedAt: null,
    acceptedAt: null,
    tagId: null,
    tagName: null,
    tagIcon: null,
    tagColor: null,
    graphLaidAt: null,
    releaseSkipped: false,
    kind: 'TASK',
    epicId: null, quick: false, autoAccepted: false, dependsOn: [], trackerIssueKey: null, trackerIssueUrl: null, trackerSyncError: null, trackerContentSynced: true, pullRequestNumber: null, pullRequestUrl: null, pullRequestFailure: null, pullRequestMergedAt: null,
    anchor: 'project:rekall task:application-improvements',
    updatedAt: '2026-09-09T10:00:00Z',
    ...wrapup
  }
}

function seed(reviewState: TaskStepState, wrapup: Partial<Task> = {}) {
  const store = useConsoleStore()
  store.tasks = [makeTask(reviewState, wrapup)]
  store.selectedTaskId = taskId
  store.isLoading = false
  store.acceptTask = vi.fn().mockResolvedValue(undefined)
  store.saveTaskDescription = vi.fn().mockResolvedValue(undefined)
  return store
}

let pinia: Pinia

function threadEntry(extra: Record<string, unknown>): Record<string, unknown> {
  return { taskId, kind: 'IMPLEMENTATION', quotedMarkdown: 'before', bodyMarkdown: 'x', replyMarkdown: null, createdAt: '2026-11-04T10:00:00Z', appliedAt: null, pass: null, takenAt: null, ...extra }
}

function render(router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:path(.*)*', component: DescriptionPane }] })) {
  return mount(DescriptionPane, {
    global: {
      plugins: [pinia, router],
      stubs: {
        AppMarkdownEditor: true,
        OpenTerminalButton: true,
        LaunchClaudeCodeButton: true
      }
    }
  })
}

describe('DescriptionPane review bar', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it('offers no Accept while a session has the stepless task running, and says what is running', async () => {
    const { fetchFeedback } = await import('@/features/feedback/api/feedback.api')
    vi.mocked(fetchFeedback).mockResolvedValue([threadEntry({ id: 'f1', seq: 4, state: 'RUNNING', pass: 2, takenAt: '2026-11-04T10:30:00Z' }), threadEntry({ id: 'f2', seq: 5, state: 'RUNNING', pass: 2, takenAt: '2026-11-04T10:30:00Z' })] as never)
    seed('RUNNING')
    const wrapper = render()
    await flushPromises()

    const bar = wrapper.get('[data-testid="description-review-bar"]')
    expect(wrapper.find('[data-testid="description-accept"]').exists()).toBe(false)
    expect(bar.text()).toContain('Pass 2 is running on #4, #5')
  })

  it('says a session is on the task when no pass is running, still without Accept', async () => {
    const { fetchFeedback } = await import('@/features/feedback/api/feedback.api')
    vi.mocked(fetchFeedback).mockResolvedValue([])
    seed('RUNNING')
    const wrapper = render()
    await flushPromises()

    expect(wrapper.find('[data-testid="description-accept"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="description-review-bar"]').text()).toContain('A session is working on this task')
  })

  it('keeps Accept as the main action once a wrapup has claimed the task, and points corrections at the description', async () => {
    const { fetchFeedback } = await import('@/features/feedback/api/feedback.api')
    vi.mocked(fetchFeedback).mockResolvedValue([])
    const store = seed('CLAIMED')
    const wrapper = render()
    await flushPromises()

    expect(wrapper.get('[data-testid="description-accept"]').text()).toBe('Accept')
    expect(wrapper.get('[data-testid="description-review-bar"]').text()).toContain('revise the description')
    expect(wrapper.find('[data-testid="revision-run-bar"]').exists()).toBe(false)

    await wrapper.get('[data-testid="description-accept"]').trigger('click')
    expect(store.acceptTask).toHaveBeenCalledWith(taskId)
  })

  it('turns Accept into Accept anyway while revisions wait, and runs them from the bar under the review bar', async () => {
    const { fetchFeedback } = await import('@/features/feedback/api/feedback.api')
    vi.mocked(fetchFeedback).mockResolvedValue([threadEntry({ id: 'f1', seq: 1, state: 'PENDING' }), threadEntry({ id: 'f2', seq: 2, state: 'PENDING', kind: 'PLAN' })] as never)
    const store = seed('CLAIMED')
    const wrapper = render()
    await flushPromises()

    const bar = wrapper.get('[data-testid="description-review-bar"]')
    expect(bar.find('[data-testid="apply-feedback"]').exists()).toBe(false)
    const accept = bar.get('[data-testid="description-accept"]')
    expect(accept.text()).toBe('Accept anyway')
    expect(accept.attributes('title')).toBe('2 revisions have not been run')
    expect(bar.text()).toContain('2 revisions are waiting for the next run')
    expect(wrapper.find('[data-testid="revision-run-bar"] [data-testid="apply-feedback"]').exists()).toBe(true)

    await accept.trigger('click')
    expect(store.acceptTask).toHaveBeenCalledWith(taskId)
  })

  it('shows no review bar while the stepless task is still open', async () => {
    seed('OPEN')
    const wrapper = render()
    await flushPromises()

    expect(wrapper.find('[data-testid="description-review-bar"]').exists()).toBe(false)
  })
})

describe('DescriptionPane component completion', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it("hands the project's components to the editor being written in, so [[ has names to offer", async () => {
    const auth: ProjectComponent = {
      id: 'c1' as ProjectComponentId,
      projectId: rekall,
      name: 'auth-service',
      folder: '/work/auth',
      summary: 'Sessions',
      description: '',
      position: 0,
      createdAt: '2026-10-08T10:00:00Z',
      updatedAt: '2026-10-08T10:00:00Z'
    }
    vi.mocked(componentsApi.fetchProjectComponents).mockResolvedValue([auth])
    seed('OPEN')
    const wrapper = render()
    await vi.dynamicImportSettled()

    expect(wrapper.getComponent({ name: 'AppMarkdownEditor' }).props('components')).toEqual([auth])
  })
})

describe('DescriptionPane page references', () => {
  it('passes the current project’s pages to the editor and opens a page by title from Read mode', async () => {
    pinia = createPinia()
    setActivePinia(pinia)
    const pageId = asProjectSectionId('deployment')
    const contextId = asSectionContextId('operations')
    const timestamp = '2026-10-08T10:00:00Z'
    vi.mocked(sectionsApi.fetchProjectSections).mockResolvedValue([
      { id: pageId, projectId: rekall, contextId, title: 'Deployment', bodyMarkdown: 'Run it.', position: 0, createdAt: timestamp, updatedAt: timestamp }
    ])
    vi.mocked(sectionsApi.fetchSectionContexts).mockResolvedValue([
      { id: contextId, projectId: rekall, title: 'Operations', position: 0, createdAt: timestamp, updatedAt: timestamp }
    ])
    seed('OPEN', { description: 'See [[page:Deployment]].' })
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:path(.*)*', component: DescriptionPane }] })
    const wrapper = render(router)
    await vi.dynamicImportSettled()

    const editor = wrapper.getComponent({ name: 'AppMarkdownEditor' })
    expect(editor.props('pages')).toEqual([{ title: 'Deployment', contextTitle: 'Operations', characters: 7 }])
    editor.vm.$emit('openPage', 'deployment')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/projects/p1/knowledge/page/deployment')
    wrapper.unmount()
  })
})

describe('DescriptionPane mode', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it('opens the next task in Write when the reader left the description in Write', async () => {
    const store = seed('OPEN', { description: 'The first brief.' })
    const wrapper = render()
    await flushPromises()
    expect(wrapper.getComponent(AppModeToggle).props('modelValue')).toBe('read')

    wrapper.getComponent(AppModeToggle).vm.$emit('update:modelValue', 'write')
    const other = { ...makeTask('OPEN'), id: 't2' as TaskId, description: 'The second brief.' }
    store.tasks = [...store.tasks, other]
    store.selectedTaskId = other.id
    await flushPromises()

    expect(wrapper.getComponent(AppModeToggle).props('modelValue')).toBe('write')
  })
})

describe('DescriptionPane width', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it('limits only the editor to the remembered page width', async () => {
    seed('OPEN', { description: 'A brief.' })
    const wrapper = render()
    await flushPromises()
    const editorColumn = wrapper.get('[data-testid="description-editor-column"]')

    expect(editorColumn.attributes('style')).toContain('max-width: 1360px')
    expect(wrapper.get('[data-testid="description-view-strip"]').attributes('style')).toBeUndefined()

    usePreferencesStore().taskWidth = 'full'
    await flushPromises()

    expect(editorColumn.attributes('style')).toContain('max-width: none')
  })
})

describe('DescriptionPane revisions', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it('reads the revisions of the task in view and keeps them behind the Revisions tab', async () => {
    const { fetchFeedback } = await import('@/features/feedback/api/feedback.api')
    vi.mocked(fetchFeedback).mockResolvedValue([threadEntry({ id: 'f1', seq: 1, state: 'APPLIED', pass: 1, takenAt: '2026-11-04T10:30:00Z', replyMarkdown: 'Done.', appliedAt: '2026-11-04T11:00:00Z' })] as never)
    seed('CLAIMED', { description: 'The brief.' })
    const wrapper = render()
    await flushPromises()

    expect(fetchFeedback).toHaveBeenCalledWith(taskId)
    expect(wrapper.find('[data-testid="feedback-dock"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="revisions-view"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="view-revisions-count"]').text()).toBe('1')

    await wrapper.get('[data-testid="view-revisions"]').trigger('click')

    expect(wrapper.findAll('[data-testid="revision-card"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="description-actions"]').getComponent(AppModeToggle).classes()).toContain('invisible')

    await wrapper.get('[data-testid="view-description"]').trigger('click')

    expect(wrapper.find('[data-testid="revisions-view"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="description-actions"]').getComponent(AppModeToggle).classes()).not.toContain('invisible')
  })

  it('discards a waiting revision from the tab, which asks the store to restore the text', async () => {
    const { fetchFeedback } = await import('@/features/feedback/api/feedback.api')
    const revision = threadEntry({ id: 'f1', seq: 1, state: 'PENDING', quotedMarkdown: 'before', bodyMarkdown: 'after' })
    vi.mocked(fetchFeedback).mockResolvedValue([revision] as never)
    const store = seed('CLAIMED')
    const discard = vi.spyOn(store, 'discardRevision').mockResolvedValue()
    const wrapper = render()
    await flushPromises()
    await wrapper.get('[data-testid="view-revisions"]').trigger('click')

    await wrapper.get('[data-testid="revision-discard"]').trigger('click')

    expect(discard).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1', quotedMarkdown: 'before' }))
  })

  it('shows one Run revision button, in the bar that appears while a revision waits, whichever tab is open', async () => {
    const { fetchFeedback } = await import('@/features/feedback/api/feedback.api')
    vi.mocked(fetchFeedback).mockResolvedValue([threadEntry({ id: 'f1', seq: 1, state: 'PENDING', quotedMarkdown: 'before', bodyMarkdown: 'after' })] as never)
    seed('OPEN')
    const wrapper = render()
    await flushPromises()

    expect(wrapper.findAll('[data-testid="apply-feedback"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="revision-run-bar"] [data-testid="apply-feedback"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="view-revisions-attention"]').exists()).toBe(true)

    await wrapper.get('[data-testid="view-revisions"]').trigger('click')

    expect(wrapper.findAll('[data-testid="apply-feedback"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="revision-run-view"]').exists()).toBe(false)
  })

  it('opens the revisions from the run bar, and shows no bar when nothing waits', async () => {
    const { fetchFeedback } = await import('@/features/feedback/api/feedback.api')
    vi.mocked(fetchFeedback).mockResolvedValue([threadEntry({ id: 'f1', seq: 1, state: 'PENDING' })] as never)
    seed('CLAIMED')
    const waiting = render()
    await flushPromises()

    await waiting.get('[data-testid="revision-run-view"]').trigger('click')

    expect(waiting.find('[data-testid="revisions-view"]').exists()).toBe(true)

    vi.mocked(fetchFeedback).mockResolvedValue([threadEntry({ id: 'f2', seq: 1, state: 'APPLIED', replyMarkdown: 'Done.' })] as never)
    await useConsoleStore().loadFeedback(taskId)
    await flushPromises()

    expect(waiting.find('[data-testid="revision-run-bar"]').exists()).toBe(false)
  })

  it('goes back to the description when another task is shown', async () => {
    const { fetchFeedback } = await import('@/features/feedback/api/feedback.api')
    vi.mocked(fetchFeedback).mockResolvedValue([])
    const store = seed('OPEN', { description: 'The first brief.' })
    const wrapper = render()
    await flushPromises()
    await wrapper.get('[data-testid="view-revisions"]').trigger('click')
    expect(wrapper.find('[data-testid="revisions-view"]').exists()).toBe(true)

    const other = { ...makeTask('OPEN'), id: 't2' as TaskId, description: 'The second brief.' }
    store.tasks = [...store.tasks, other]
    store.selectedTaskId = other.id
    await flushPromises()

    expect(wrapper.find('[data-testid="revisions-view"]').exists()).toBe(false)
  })
})

describe('DescriptionPane voice dictation', () => {
  beforeEach(() => {
    installStorage()
    pinia = createPinia()
    setActivePinia(pinia)
    startVoiceSessionMock.mockReset()
    finishVoiceSessionMock.mockReset()
  })

  it('shows dictation only in write mode, appends a paragraph beside existing text, and triggers scheduleSave', async () => {
    vi.useFakeTimers()
    try {
      saveVoiceSelection({
        provider: 'CLAUDE',
        model: 'claude-sonnet-4-5',
        effort: 'low',
        language: 'it'
      })
      startVoiceSessionMock.mockResolvedValue({
        sessionId: 'sess-desc',
        provider: 'CLAUDE',
        mode: 'local_asr_with_refinement',
        language: 'it'
      })
      finishVoiceSessionMock.mockResolvedValue({
        text: 'Secondo paragrafo dettato.',
        detectedLanguage: 'it',
        formattingApplied: true
      })

      const { fetchFeedback } = await import('@/features/feedback/api/feedback.api')
      vi.mocked(fetchFeedback).mockResolvedValue([])
      const store = seed('OPEN', { description: 'Primo paragrafo esistente.' })
      const wrapper = render()
      await flushPromises()

      // Hidden in read mode
      expect(wrapper.find('[data-testid="voice-mic-button"]').exists()).toBe(false)

      // Switch to write mode -> visible
      wrapper.getComponent(AppModeToggle).vm.$emit('update:modelValue', 'write')
      await flushPromises()
      expect(wrapper.find('[data-testid="voice-mic-button"]').exists()).toBe(true)

      await wrapper.get('[data-testid="voice-mic-button"]').trigger('click')
      await flushPromises()
      expect(startVoiceSessionMock).toHaveBeenCalledWith(
        { provider: 'CLAUDE', model: 'claude-sonnet-4-5', effort: 'low', language: 'it' },
        expect.any(AbortSignal)
      )

      await wrapper.get('[data-testid="voice-stop"]').trigger('click')
      await flushPromises()

      vi.advanceTimersByTime(800)
      await flushPromises()

      expect(store.saveTaskDescription).toHaveBeenCalledWith(
        taskId,
        'Primo paragrafo esistente.\n\nSecondo paragrafo dettato.'
      )
    } finally {
      vi.useRealTimers()
    }
  })
})
