import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createRouter, createWebHistory, type Router } from 'vue-router'
import WrapupPane from '@/features/wrapup/components/WrapupPane.vue'
import * as changesApi from '@/features/knowledge/api/changes.api'
import * as sectionsApi from '@/features/project/api/project-sections.api'
import { visitOf, type PageVisit } from '@/common/shell/page-visit'
import { useConsoleStore } from '@/stores/console.store'
import { usePageVisitStore } from '@/stores/pageVisit.store'
import type { PendingChange } from '@/features/knowledge/model/change'
import { asProjectId, type TaskId } from '@/model/branded'
import { operations, page, pageRewrite, RUN } from '../knowledge/knowledge-fixtures'
import { installFakeBrowserHistory } from '../../support/fakeBrowserHistory'
import { taskFixture } from '../../support/taskFixture'
import { TASK } from './fixtures'

vi.mock('@/features/knowledge/api/changes.api')
vi.mock('@/features/project/api/project-sections.api')
vi.mock('@/features/wrapup/api/wrapup-freshness.api', () => ({ fetchWrapupFreshness: vi.fn(async () => null) }))

const stream = vi.hoisted(() => new Map<string, (event: Event) => void>())
vi.mock('@/common/stream/consoleEventStream', () => ({
  isConsoleStreamOpen: () => true,
  subscribeToFrame: (frame: string, listener: (event: Event) => void) => {
    stream.set(frame, listener)
    return () => stream.delete(frame)
  }
}))

const PROJECT = asProjectId('5b0c7a52-4a0e-4a53-9a3e-0d6f3c1f7a10')
const BODY = 'Built.\n\n- [[page:Deployment]]\n- [[page:Monitoring]]\n- [[page:Ghost]]\n'
const WRAPUP_PATH = `/task/${TASK}/wrapup`

let pinia: Pinia
let router: Router
let pane: VueWrapper
let restoreHistory: () => void

function newPage(id: string, title: string, over: Partial<PendingChange> = {}): PendingChange {
  return pageRewrite(id, title, { projectId: PROJECT, action: 'ADD', before: null, ...over })
}

function waiting(...pending: PendingChange[]): void {
  vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending, settled: [] })
}

async function render(): Promise<void> {
  const store = useConsoleStore()
  store.tasks = [{ ...taskFixture(TASK), projectId: PROJECT }]
  store.wrapups = [{ taskId: TASK, bodyMarkdown: BODY, writtenBy: 'CLAUDE', updatedAt: '2026-12-01T10:00:00Z' }] as unknown as typeof store.wrapups
  store.selectedTaskId = TASK
  router = createRouter({ history: createWebHistory(), routes: [{ path: '/:path(.*)*', component: { template: '<div />' } }] })
  await router.push(WRAPUP_PATH)
  pane = mount(WrapupPane, { props: { embedded: true }, global: { plugins: [pinia, router], stubs: { WrapupFreshnessTag: true } }, attachTo: document.body })
  await vi.dynamicImportSettled()
  await vi.waitFor(() => expect(link('Ghost').dataset['state']).toBe('missing'))
}

function link(title: string): HTMLElement {
  return pane.get<HTMLElement>(`.rk-page-ref[data-page="${title}"]`).element
}

async function click(title: string): Promise<void> {
  link(title).click()
  await flushPromises()
}

beforeEach(() => {
  restoreHistory = installFakeBrowserHistory()
  pinia = createPinia()
  setActivePinia(pinia)
  vi.mocked(sectionsApi.fetchProjectSections).mockResolvedValue([page('s-2', 'Deployment')])
  vi.mocked(sectionsApi.fetchSectionContexts).mockResolvedValue([operations])
  waiting(newPage('c-1', 'Monitoring'))
})

afterEach(() => {
  pane.unmount()
  restoreHistory()
})

describe('the page links of a wrapup', () => {
  it('opens a page the project has, and leaves the visit on the new history entry', async () => {
    await render()

    await click('Deployment')

    expect(router.currentRoute.value.path).toBe(`/projects/${PROJECT}/knowledge/page/s-2`)
    expect(visitOf(router.options.history.state)).toEqual({ taskId: TASK, page: 'Deployment', linkIndex: 0, scrollTop: 0 })
  })

  it('opens the proposal of a page that waits for review', async () => {
    await render()
    expect(link('Monitoring').dataset['state']).toBe('waiting')

    await click('Monitoring')

    expect(router.currentRoute.value.path).toBe(`/projects/${PROJECT}/knowledge/changes/c-1`)
  })

  it('opens the restructure of a new page that waits inside one', async () => {
    waiting(newPage('c-1', 'Monitoring', { runId: RUN }))
    await render()

    await click('Monitoring')

    expect(router.currentRoute.value.path).toBe(`/projects/${PROJECT}/knowledge/changes/restructures/${RUN}`)
  })

  it('opens nothing for a page the project does not have', async () => {
    await render()

    await click('Ghost')

    expect(router.currentRoute.value.path).toBe(WRAPUP_PATH)
  })

  it('opens the page, not the proposal, when the title has both', async () => {
    waiting(newPage('c-2', 'deployment'), pageRewrite('c-3', 'Deployment'), newPage('c-1', 'Monitoring'))
    await render()
    expect(link('Deployment').dataset['state']).toBe('found')

    await click('Deployment')

    expect(router.currentRoute.value.path).toBe(`/projects/${PROJECT}/knowledge/page/s-2`)
  })

  it('follows a proposal rejected while the wrapup is open', async () => {
    await render()
    waiting()

    stream.get('knowledge')?.(Object.assign(new Event('knowledge'), { data: JSON.stringify({ projectId: PROJECT }) }))

    await vi.waitFor(() => expect(link('Monitoring').dataset['state']).toBe('missing'))
  })
})

describe('the way back to a wrapup', () => {
  async function returnTo(visit: PageVisit): Promise<void> {
    const wrapup = { name: 'task', params: { id: visit.taskId, tab: 'wrapup' } }
    const elsewhere = { name: 'project-detail', params: {} }
    const visits = usePageVisitStore()
    visits.land({ visit, to: elsewhere, from: wrapup, delta: null })
    visits.land({ visit: null, to: wrapup, from: elsewhere, delta: -1 })
    await render()
  }

  it('puts the reader back on the link that was opened', async () => {
    await returnTo({ taskId: TASK, page: 'Monitoring', linkIndex: 1, scrollTop: 0 })

    await vi.waitFor(() => expect(document.activeElement).toBe(link('Monitoring')))
    expect(link('Monitoring').querySelector('.rk-page-ref-mark')).not.toBeNull()
  })

  it('marks nothing on the wrapup of another task', async () => {
    await returnTo({ taskId: 't-9' as TaskId, page: 'Monitoring', linkIndex: 1, scrollTop: 0 })

    expect(pane.find('.rk-page-ref-mark').exists()).toBe(false)
  })
})
