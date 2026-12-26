import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import KnowledgeCountSegment from '@/features/knowledge/components/KnowledgeCountSegment.vue'
import KnowledgeReviewPane from '@/features/knowledge/components/KnowledgeReviewPane.vue'
import * as changesApi from '@/features/knowledge/api/changes.api'
import { changesDestination } from '@/features/knowledge/lib/changes-destination'
import { useConsoleStore } from '@/stores/console.store'
import type { Project, Task } from '@/features/catalog/model/catalog'
import { asProjectId, asTaskId } from '@/model/branded'
import { pageRewrite, PROJECT, waitingRunChange } from './knowledge-fixtures'

vi.mock('@/features/knowledge/api/changes.api')

const OTHER = asProjectId('p-2')

let pinia: Pinia
let router: Router

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/projects', name: 'projects', component: { template: '<div />' } },
      { path: '/review/:key?', name: 'review', component: { template: '<div />' } },
      { path: '/review/knowledge', name: 'review-knowledge', component: { template: '<div />' } },
      { path: '/:p(.*)*', component: { template: '<div />' } }
    ]
  })
  vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([{ projectId: PROJECT, count: 2 }])
  vi.mocked(changesApi.fetchChanges).mockResolvedValue({
    pending: [pageRewrite('c-1', 'Setup'), pageRewrite('c-2', 'Contributing', { stale: true })],
    settled: []
  })
})

describe('where waiting changes are read', () => {
  it.each([
    ['the project in view', [PROJECT, OTHER], OTHER, '/projects/p-2/knowledge/changes'],
    ['the only project with any', [PROJECT], OTHER, '/projects/p-1/knowledge/changes'],
    ['Review · Knowledge when several have some', [PROJECT, OTHER], null, '/review/knowledge']
  ])('leads to %s', (_, waiting, shown, path) => {
    expect(changesDestination(waiting, shown)).toBe(path)
  })
})

describe('the header count', () => {
  it('counts the waiting changes and leads to them', async () => {
    const segment = mount(KnowledgeCountSegment, { global: { plugins: [pinia, router] } })
    await flushPromises()

    const link = segment.get('[data-testid="knowledge-count"]')
    expect(link.text()).toBe('2')
    expect(link.attributes('title')).toBe('2 knowledge changes waiting')
    expect(link.attributes('href')).toBe('/projects/p-1/knowledge/changes')
  })

  it('is not drawn while nothing waits', async () => {
    vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([])
    const segment = mount(KnowledgeCountSegment, { global: { plugins: [pinia, router] } })
    await flushPromises()

    expect(segment.find('[data-testid="knowledge-count"]').exists()).toBe(false)
  })
})

describe('the Knowledge tab on Review', () => {
  function seedTwoProjects() {
    useConsoleStore().projects = [
      { id: PROJECT, title: 'Vega', companyName: 'Initech' } as unknown as Project,
      { id: OTHER, title: 'Orion', companyName: 'Northstar' } as unknown as Project
    ]
    vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([
      { projectId: PROJECT, count: 3 },
      { projectId: OTHER, count: 1 }
    ])
    vi.mocked(changesApi.fetchChanges).mockImplementation(async (projectId) => {
      if (projectId === PROJECT) {
        return {
          pending: [
            waitingRunChange('c-1', 'Webhook delivery'),
            waitingRunChange('c-2', 'Staging replay'),
            pageRewrite('c-3', 'Contributing', { stale: true })
          ],
          settled: []
        }
      }
      return {
        pending: [
          pageRewrite('c-4', 'WAL recovery runbook', {
            projectId: OTHER,
            action: 'ADD',
            sourceTaskCodes: ['OR-19']
          })
        ],
        settled: []
      }
    })
  }

  it('loads counts on mount and shows company, stale, restructure, task chips, preview rows and one amber key', async () => {
    seedTwoProjects()
    const view = mount(KnowledgeReviewPane, { global: { plugins: [pinia, router] } })
    expect(view.find('[data-testid="review-knowledge-loading"]').exists()).toBe(true)
    await flushPromises()

    expect(changesApi.fetchPendingCounts).toHaveBeenCalledOnce()
    expect(view.find('[data-testid="review-knowledge-loading"]').exists()).toBe(false)
    expect(view.get('[data-testid="review-knowledge-summary"]').text()).toBe('4 waiting across 2 projects')

    const vega = view.get('[data-testid="review-knowledge-p-1"]')
    expect(vega.text()).toContain('Vega')
    expect(vega.text()).toContain('Initech')
    expect(vega.text()).toContain('3 changes waiting')
    expect(vega.get('[data-testid="review-knowledge-restructure"]').text()).toContain('Restructure · 2 changes')
    expect(vega.get('[data-testid="review-knowledge-stale"]').text()).toBe('1 out of date')
    expect(vega.text()).toContain('task:VG-30')
    expect(vega.findAll('[data-testid="review-knowledge-change"]')).toHaveLength(3)
    expect(vega.text()).toContain('Webhook delivery')
    expect(vega.text()).toContain('Rewrite page')
    expect(vega.get('[data-testid="review-knowledge-open"]').attributes('href')).toBe('/projects/p-1/knowledge/changes')
    expect(vega.get('[data-testid="review-knowledge-open"]').classes()).toContain('key-gold')

    const orion = view.get('[data-testid="review-knowledge-p-2"]')
    expect(orion.text()).toContain('Orion')
    expect(orion.text()).toContain('Northstar')
    expect(orion.text()).toContain('1 change waiting')
    expect(orion.text()).toContain('New page')
    expect(orion.text()).toContain('WAL recovery runbook')
    expect(orion.get('[data-testid="review-knowledge-open"]').classes()).toContain('key-slate')
    expect(orion.get('[data-testid="review-knowledge-open"]').classes()).not.toContain('key-gold')
  })

  it('filters by company, project, task code and change title and shows a clearable no-match message', async () => {
    seedTwoProjects()
    const view = mount(KnowledgeReviewPane, { global: { plugins: [pinia, router] } })
    await flushPromises()

    const input = view.get('[data-testid="review-knowledge-filter"]')
    await input.setValue('Northstar')
    expect(view.find('[data-testid="review-knowledge-p-1"]').exists()).toBe(false)
    expect(view.find('[data-testid="review-knowledge-p-2"]').exists()).toBe(true)
    expect(view.get('[data-testid="review-knowledge-p-2"] [data-testid="review-knowledge-open"]').classes()).toContain('key-gold')

    await input.setValue('Vega')
    expect(view.find('[data-testid="review-knowledge-p-1"]').exists()).toBe(true)
    expect(view.find('[data-testid="review-knowledge-p-2"]').exists()).toBe(false)

    await input.setValue('OR-19')
    expect(view.find('[data-testid="review-knowledge-p-2"]').exists()).toBe(true)
    expect(view.find('[data-testid="review-knowledge-p-1"]').exists()).toBe(false)

    await input.setValue('Webhook delivery')
    expect(view.find('[data-testid="review-knowledge-p-1"]').exists()).toBe(true)
    expect(view.find('[data-testid="review-knowledge-p-2"]').exists()).toBe(false)

    await input.setValue('no-such-change')
    expect(view.get('[data-testid="review-knowledge-no-results"]').text()).toContain('No knowledge changes match your filter.')
    await view.get('[data-testid="review-knowledge-clear-filter"]').trigger('click')
    expect(view.find('[data-testid="review-knowledge-p-1"]').exists()).toBe(true)
    expect(view.find('[data-testid="review-knowledge-p-2"]').exists()).toBe(true)
  })

  it('says on each row why the change was proposed, which task it came from and that it is out of date', async () => {
    seedTwoProjects()
    const view = mount(KnowledgeReviewPane, { global: { plugins: [pinia, router] } })
    await flushPromises()

    const rows = view.get('[data-testid="review-knowledge-p-2"]').findAll('[data-testid="review-knowledge-change"]')
    expect(rows[0]!.get('[data-testid="review-knowledge-reason"]').text()).toBe(pageRewrite('c-4', 'WAL recovery runbook').reason)
    expect(rows[0]!.get('[data-testid="task-code-chip"]').text()).toBe('task:OR-19')
    expect(view.get('[data-testid="review-knowledge-p-1"]').findAll('[data-testid="review-knowledge-change"]')[2]!.text()).toContain('Out of date')
  })

  it('filters by the reason a change was proposed', async () => {
    seedTwoProjects()
    vi.mocked(changesApi.fetchChanges).mockImplementation(async (projectId) => ({
      pending: [pageRewrite(`c-${projectId}`, 'Setup', { projectId, reason: projectId === OTHER ? 'Ledger was rebuilt' : 'Ports moved' })],
      settled: []
    }))
    const view = mount(KnowledgeReviewPane, { global: { plugins: [pinia, router] } })
    await flushPromises()

    await view.get('[data-testid="review-knowledge-filter"]').setValue('rebuilt')

    expect(view.find('[data-testid="review-knowledge-p-2"]').exists()).toBe(true)
    expect(view.find('[data-testid="review-knowledge-p-1"]').exists()).toBe(false)
  })

  it('links back to Claims when no knowledge changes wait but claims do', async () => {
    vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([])
    useConsoleStore().tasks = [
      { id: asTaskId('t-1'), reviewActive: true, reviewState: 'CLAIMED', stepCount: 0 } as unknown as Task
    ]
    const view = mount(KnowledgeReviewPane, { global: { plugins: [pinia, router] } })
    await flushPromises()

    expect(view.get('[data-testid="review-knowledge-empty"]').text()).toContain('No knowledge changes wait for you.')
    expect(view.get('[data-testid="review-jump-claims"]').attributes('href')).toBe('/review')
    expect(view.get('[data-testid="review-jump-claims"]').text()).toBe('Review 1 claim')
  })

  it('shows the all-clear empty state when neither claims nor knowledge changes wait', async () => {
    vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([])
    const view = mount(KnowledgeReviewPane, { global: { plugins: [pinia, router] } })
    await flushPromises()

    expect(view.get('[data-testid="review-empty"]').text()).toContain('Nothing waits for you.')
  })
})
