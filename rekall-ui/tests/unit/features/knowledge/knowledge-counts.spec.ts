import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import KnowledgeCountSegment from '@/features/knowledge/components/KnowledgeCountSegment.vue'
import KnowledgeReviewGroup from '@/features/knowledge/components/KnowledgeReviewGroup.vue'
import * as changesApi from '@/features/knowledge/api/changes.api'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { changesDestination } from '@/features/knowledge/lib/changes-destination'
import { useConsoleStore } from '@/stores/console.store'
import type { Project } from '@/features/catalog/model/catalog'
import { asProjectId } from '@/model/branded'
import { pageRewrite, PROJECT } from './knowledge-fixtures'

vi.mock('@/features/knowledge/api/changes.api')

const OTHER = asProjectId('p-2')

let pinia: Pinia
let router: Router

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<div />' } }] })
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

describe('the knowledge changes on Review', () => {
  async function group(claimsWaiting: boolean) {
    useConsoleStore().projects = [{ id: PROJECT, title: 'Vega' } as unknown as Project]
    const view = mount(KnowledgeReviewGroup, { props: { claimsWaiting }, global: { plugins: [pinia, router] } })
    await useKnowledgeChangesStore().loadCounts()
    await flushPromises()
    return view
  }

  it('says per project how many wait, from which tasks and how many are out of date', async () => {
    const view = await group(false)

    const row = view.get('[data-testid="review-knowledge-p-1"]')
    expect(row.text()).toContain('Vega')
    expect(row.text()).toContain('2 changes waiting')
    expect(row.text()).toContain('task:VG-30')
    expect(row.text()).toContain('1 out of date')
    expect(row.get('[data-testid="review-knowledge-open"]').attributes('href')).toBe('/projects/p-1/knowledge/changes')
    expect(row.get('[data-testid="review-knowledge-open"]').classes()).toContain('key-gold')
  })

  it('leaves the amber to the claims while one waits', async () => {
    const view = await group(true)

    expect(view.get('[data-testid="review-knowledge-open"]').classes()).not.toContain('key-gold')
  })
})
