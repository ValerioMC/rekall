import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { ApiError } from '@/api/client'
import KnowledgeChanges from '@/features/knowledge/components/KnowledgeChanges.vue'
import * as changesApi from '@/features/knowledge/api/changes.api'
import * as runsApi from '@/features/knowledge/api/runs.api'
import * as versionsApi from '@/features/knowledge/api/versions.api'
import { useToastStore } from '@/stores/toast.store'
import type { PendingChange, SettledChange } from '@/features/knowledge/model/change'
import type { CurrentKnowledge } from '@/features/knowledge/lib/change-detail'
import type { DiscussionAccess } from '@/features/knowledge/lib/page-discussion'
import { asKnowledgeChangeId, asKnowledgeVersionId } from '@/model/branded'
import { component, entry, operations, page, pageRewrite, PROJECT, RUN, settled, waitingRunChange } from './knowledge-fixtures'

vi.mock('@/features/knowledge/api/changes.api')
vi.mock('@/features/knowledge/api/versions.api')
vi.mock('@/features/knowledge/api/runs.api')

const current: CurrentKnowledge = {
  sections: [page('s-1', 'Setup', 0, 'Text.')],
  contexts: [operations],
  entries: [entry('dashboard')],
  components: [component('api')],
  blueprint: ''
}

const rewrite = pageRewrite('c-1', 'Setup')
const stale = pageRewrite('c-2', 'Contributing', { stale: true })
const addedPage = pageRewrite('c-3', 'Alerting', {
  action: 'ADD',
  before: null,
  after: { subject: 'PAGE', title: 'Alerting', area: 'Operations', body: 'How an alert reaches you.' }
})
const waitingEntry = pageRewrite('c-4', 'Latency alerts', {
  subject: 'COORDINATE',
  action: 'ADD',
  before: null,
  after: {
    subject: 'COORDINATE', page: 'Alerting', pageId: null, name: 'Latency alerts', environment: 'production',
    address: 'https://grafana.vega.example/latency', note: '', connection: 'Grafana'
  },
  blocker: { kind: 'PAGE_WAITING', changeId: asKnowledgeChangeId('c-3'), page: 'Alerting' }
})

const NO_DISCUSSION: DiscussionAccess = { live: null, refusal: null, launching: false }

let pinia: Pinia
let router: Router
let wrapper: VueWrapper | null = null

function answer(pending: readonly PendingChange[], decided: readonly SettledChange[] = []): void {
  vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending, settled: decided })
}

async function render(openId: string | null = null, discussion: DiscussionAccess = NO_DISCUSSION): Promise<VueWrapper> {
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<div />' } }] })
  wrapper = mount(KnowledgeChanges, {
    props: { projectId: PROJECT, openId: openId ? asKnowledgeChangeId(openId) : null, current, discussion },
    global: { plugins: [pinia, router], stubs: { AppMarkdownEditor: true } },
    attachTo: document.body
  })
  await flushPromises()
  return wrapper
}

const card = (view: VueWrapper, id: string) => view.get(`[data-testid="change-${id}"]`)

async function press(view: VueWrapper, testid: string): Promise<void> {
  await view.get(`[data-testid="${testid}"]`).trigger('click')
  await flushPromises()
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  answer([rewrite, stale])
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('the waiting changes', () => {
  it('lets the reader retry a failed load without showing an empty list', async () => {
    vi.mocked(changesApi.fetchChanges).mockRejectedValueOnce(new Error('Unavailable'))
    const view = await render()

    expect(view.get('[data-testid="empty-state"]').text()).toContain('Waiting changes did not load')
    expect(view.find('[data-testid="changes-empty"]').exists()).toBe(false)

    await view.get('[data-testid="empty-state"] button').trigger('click')
    await flushPromises()

    expect(card(view, 'c-1').find('[data-testid="change-detail"]').exists()).toBe(true)
    expect(view.find('[data-testid="empty-state"]').exists()).toBe(false)
  })

  it('opens the first change, with its reason and its before and after', async () => {
    const view = await render()

    expect(view.get('[data-testid="changes-count"]').text()).toBe('2 waiting, nothing changes until you accept')
    const first = card(view, 'c-1')
    expect(first.get('[data-testid="change-verb"]').text()).toBe('Rewrite page')
    expect(first.text()).toContain('Local metrics were missing.')
    expect(first.text()).toContain('task:VG-30')
    expect(first.get('[data-testid="compared-removed"]').text()).toBe('Text.')
    expect(first.get('[data-testid="compared-added"]').text()).toBe('New text.')
    expect(card(view, 'c-2').find('[data-testid="change-detail"]').exists()).toBe(false)
  })

  it('opens the change the address names, and names the one picked', async () => {
    const view = await render('c-2')
    expect(card(view, 'c-2').find('[data-testid="change-detail"]').exists()).toBe(true)

    await card(view, 'c-1').get('[data-testid="change-title"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/projects/p-1/knowledge/changes/c-1')
  })

  it('marks a change out of date, says why and offers no accept', async () => {
    const view = await render('c-2')

    const out = card(view, 'c-2')
    expect(out.get('[data-testid="change-stale"]').text()).toBe('Out of date')
    expect(out.get('[data-testid="change-hold"]').text()).toContain('Out of date: the page is not as it was')
    expect(out.get('[data-testid="change-accept"]').attributes('disabled')).toBeDefined()
    expect(out.get('[data-testid="change-reject"]').attributes('disabled')).toBeUndefined()
  })

  it('leads from an entry to the new page that has to be accepted first', async () => {
    answer([waitingEntry, addedPage])
    const view = await render()

    const held = card(view, 'c-4')
    expect(held.text()).toContain('Needs page Alerting first')
    expect(held.get('[data-testid="change-facts"]').text()).toContain('https://grafana.vega.example/latency')
    expect(held.get('[data-testid="change-accept"]').attributes('disabled')).toBeDefined()
    await press(view, 'change-show-first')

    expect(router.currentRoute.value.path).toBe('/projects/p-1/knowledge/changes/c-3')
  })

  it('names the entries a page removal takes with it', async () => {
    answer([pageRewrite('c-5', 'Setup', { action: 'REMOVE', after: null })])
    const view = await render()

    expect(view.get('[data-testid="change-block-removed"]').text()).toBe('Text.')
    expect(view.get('[data-testid="change-also-removes"]').text()).toContain('Also removes 1 Where to find it entry: dashboard')
  })

  it('accepts a change, says so and reports the knowledge base as written', async () => {
    const view = await render()
    answer([stale], [settled('c-1')])

    await card(view, 'c-1').get('[data-testid="change-accept"]').trigger('click')
    await flushPromises()

    expect(changesApi.decideChange).toHaveBeenCalledWith('c-1', 'accept')
    expect(view.find('[data-testid="change-c-1"]').exists()).toBe(false)
    expect(useToastStore().toasts[0]?.message).toBe('Rewrite page Setup: applied')
    expect(view.emitted('applied')).toHaveLength(1)
  })

  it('rejects a change without reporting a write', async () => {
    const view = await render()

    await card(view, 'c-1').get('[data-testid="change-reject"]').trigger('click')
    await flushPromises()

    expect(changesApi.decideChange).toHaveBeenCalledWith('c-1', 'reject')
    expect(view.emitted('applied')).toBeUndefined()
  })

  it('keeps a refused accept on screen with the reason', async () => {
    const view = await render()
    vi.mocked(changesApi.decideChange).mockRejectedValue(new ApiError(409, 'This change is out of date: reject it.', ''))

    await card(view, 'c-1').get('[data-testid="change-accept"]').trigger('click')
    await flushPromises()

    expect(view.get('[data-testid="change-refusal"]').text()).toContain('This change is out of date: reject it.')
    expect(useToastStore().toasts).toHaveLength(0)
    expect(view.emitted('applied')).toBeUndefined()
  })

  it('accepts all, and shows the change that stopped it when it is refused', async () => {
    const view = await render()
    vi.mocked(changesApi.decideAllChanges).mockRejectedValue(new ApiError(409, 'Nothing was accepted.', ''))

    expect(view.get('[data-testid="accept-all"]').text()).toBe('Accept all 2')
    await press(view, 'accept-all')
    expect(view.get('[data-testid="change-refusal"]').text()).toContain('Nothing was accepted.')
    await press(view, 'refusal-show')

    expect(router.currentRoute.value.path).toBe('/projects/p-1/knowledge/changes/c-2')
  })

  it('asks before rejecting all', async () => {
    const view = await render()

    await press(view, 'reject-all')
    expect(changesApi.decideAllChanges).not.toHaveBeenCalled()
    await press(view, 'reject-all-keep')
    await press(view, 'reject-all')
    await press(view, 'reject-all-confirm')

    expect(changesApi.decideAllChanges).toHaveBeenCalledWith(PROJECT, 'reject')
  })

  it('keeps the settled changes folded, and brings back an accepted removal', async () => {
    answer([], [settled('c-8', { action: 'REMOVE', restorableVersionId: asKnowledgeVersionId('v-1') }), settled('c-9', { state: 'REJECTED' })])
    const view = await render()

    expect(view.get('[data-testid="changes-empty"]').text()).toContain('Nothing waits.')
    expect(view.find('[data-testid="settled-list"]').exists()).toBe(false)
    await press(view, 'settled-toggle')
    expect(view.get('[data-testid="settled-c-9"]').text()).toContain('Rejected')
    expect(view.get('[data-testid="settled-c-9"]').find('[data-testid="settled-restore"]').exists()).toBe(false)
    await press(view, 'settled-restore')

    expect(versionsApi.restoreVersion).toHaveBeenCalledWith('v-1')
    expect(view.emitted('applied')).toHaveLength(1)
  })
})

describe('a restructure among the waiting changes', () => {
  it('shows its changes as one card, and applies them all with one key', async () => {
    answer([waitingRunChange('c-8', 'Setup'), waitingRunChange('c-9', 'Deployment'), rewrite])
    const view = await render()

    expect(view.get('[data-testid="run-group"]').text()).toContain('2 changes from one session')
    expect(view.find('[data-testid="change-c-8"]').exists()).toBe(false)
    expect(view.find('[data-testid="change-c-1"]').exists()).toBe(true)
    await press(view, 'run-group-apply')

    expect(runsApi.moveRun).toHaveBeenCalledWith(RUN, 'apply')
  })
})

describe('knowledge_page_discussion on a waiting change', () => {
  const discussKey = (view: VueWrapper, id: string) => view.find(`[data-testid="change-${id}"] [data-testid="discuss-key"]`)

  it('offers Discuss on the open standalone page change only', async () => {
    answer([rewrite, pageRewrite('c-5', 'Contributing')])
    const view = await render()

    expect(discussKey(view, 'c-1').exists()).toBe(true)
    expect(discussKey(view, 'c-5').exists()).toBe(false)
  })

  it.each([
    ['an out-of-date change', () => stale, 'c-2'],
    ['a removal', () => pageRewrite('c-6', 'Setup', { action: 'REMOVE', after: null }), 'c-6'],
    ['an entry', () => waitingEntry, 'c-4'],
    ['a change of a restructure run', () => waitingRunChange('c-8', 'Setup'), 'c-8']
  ])('offers no Discuss on %s', async (_name, change, id) => {
    answer([change()])
    const view = await render(id)

    expect(discussKey(view, id).exists()).toBe(false)
  })

  it('offers it on a waiting page add', async () => {
    answer([addedPage])
    const view = await render('c-3')

    expect(discussKey(view, 'c-3').exists()).toBe(true)
  })

  it('asks to discuss the change by its own id', async () => {
    const view = await render()

    await press(view, 'discuss-key')

    expect(view.emitted('discuss')).toEqual([[{ kind: 'change', id: 'c-1' }]])
  })

  it('shows the discussion already open on the change instead of starting another', async () => {
    const view = await render(null, { live: { kind: 'change', id: asKnowledgeChangeId('c-1') }, refusal: null, launching: false })

    expect(discussKey(view, 'c-1').text()).toBe('Show discussion')
    await press(view, 'discuss-key')

    expect(view.emitted('showDiscussion')).toHaveLength(1)
    expect(view.emitted('discuss')).toBeUndefined()
  })

  it('says Discuss again while the open discussion is about something else', async () => {
    const view = await render(null, { live: { kind: 'change', id: asKnowledgeChangeId('c-9') }, refusal: null, launching: false })

    expect(discussKey(view, 'c-1').text()).toBe('Discuss')
  })

  it('keeps the key off and says why when no session can start', async () => {
    const view = await render(null, { live: null, refusal: 'Set this project\'s folder in Settings to open a session from it', launching: false })

    expect(discussKey(view, 'c-1').attributes('disabled')).toBeDefined()
    expect(discussKey(view, 'c-1').element.parentElement?.getAttribute('title')).toContain('Set this project')
  })
})
