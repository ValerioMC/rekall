import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import ProjectSummaryPage from '@/features/catalog/components/ProjectSummaryPage.vue'
import * as connectionsApi from '@/features/connection/api/connections.api'
import { useConsoleStore } from '@/stores/console.store'
import { project, task } from '../project/project-task-fixtures'
import type { ProjectId } from '@/model/branded'

vi.mock('@/features/connection/api/connections.api')

let pinia: Pinia
let router: Router
let wrapper: VueWrapper | null = null

async function render(path = '/summary/vega'): Promise<VueWrapper> {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/summary/:id', name: 'project-summary', component: { template: '<div />' } },
      { path: '/companies/:id?', name: 'companies', component: { template: '<div />' } },
      { path: '/connections/:id?', name: 'connections', component: { template: '<div />' } },
      { path: '/:p(.*)*', component: { template: '<div />' } }
    ]
  })
  await router.push(path)
  wrapper = mount(ProjectSummaryPage, { global: { plugins: [pinia, router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  vi.mocked(connectionsApi.fetchProjectConnections).mockResolvedValue([])
  const store = useConsoleStore()
  store.isLoading = false
  store.projects = [project('vega', 'Vega', { repoFolder: '/work/vega' })]
  const mine = { projectId: 'vega' as ProjectId }
  store.tasks = [
    task('waiting', { ...mine, title: 'Waiting', reviewActive: true, reviewState: 'CLAIMED' }),
    task('moving', { ...mine, title: 'Moving', status: 'IN_PROGRESS' }),
    task('later', { ...mine, title: 'Later', status: 'TODO' })
  ]
  store.steps = []
  store.timeEntries = []
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('the project summary', () => {
  it('lists what waits for the reader apart from what is in progress, and leaves out the rest', async () => {
    const page = await render()

    const groups = page.findAll('[data-testid="task-group"]').map((group) => ({
      title: group.get('h2').text(),
      tasks: group.findAll('[data-testid="summary-task"] a').map((link) => link.text())
    }))
    expect(groups).toEqual([
      { title: 'Waiting for you', tasks: ['Waiting'] },
      { title: 'In progress', tasks: ['Moving'] }
    ])
  })

  it('says where the project lives', async () => {
    const page = await render()

    expect(page.text()).toContain('/work/vega')
    expect(page.get('[data-testid="project-bindings"]').text()).toBe('None bound')
  })

  it('leads to the project page and to its settings', async () => {
    const page = await render()

    await page.get('[data-testid="open-project"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/projects/vega')

    await router.push('/summary/vega')
    await page.get('[data-testid="edit-project"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/projects/vega/settings')
  })

  it('says a project that is gone no longer exists', async () => {
    const page = await render('/summary/vanished')

    expect(page.find('[data-testid="project-not-found"]').exists()).toBe(true)
  })
})
