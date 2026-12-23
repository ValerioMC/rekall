import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import ProjectSummaryPage from '@/features/catalog/components/ProjectSummaryPage.vue'
import * as connectionsApi from '@/features/connection/api/connections.api'
import * as sectionsApi from '@/features/project/api/project-sections.api'
import * as componentsApi from '@/features/project/api/project-components.api'
import * as graphsApi from '@/features/graph/api/deployment-graphs.api'
import * as diagramApi from '@/features/diagram/api/diagrams.api'
import * as changesApi from '@/features/knowledge/api/changes.api'
import { useConsoleStore } from '@/stores/console.store'
import { useProjectTasksStore } from '@/features/project/store/projectTasks.store'
import { project, step, task } from '../project/project-task-fixtures'
import type { ProjectId } from '@/model/branded'

vi.mock('@/features/connection/api/connections.api')
vi.mock('@/features/project/api/project-sections.api')
vi.mock('@/features/project/api/project-components.api')
vi.mock('@/features/graph/api/deployment-graphs.api')
vi.mock('@/features/diagram/api/diagrams.api')
vi.mock('@/features/knowledge/api/changes.api')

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
  vi.mocked(sectionsApi.fetchProjectSections).mockResolvedValue([])
  vi.mocked(sectionsApi.fetchSectionContexts).mockResolvedValue([])
  vi.mocked(componentsApi.fetchProjectComponents).mockResolvedValue([])
  vi.mocked(graphsApi.fetchDeploymentGraphs).mockResolvedValue([])
  vi.mocked(diagramApi.fetchDiagrams).mockResolvedValue([])
  vi.mocked(changesApi.fetchPendingCounts).mockResolvedValue([])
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

  it('prints the stored status of each task, with the work glyphs beside it', async () => {
    const store = useConsoleStore()
    store.tasks = [...store.tasks, task('busy', { projectId: 'vega' as ProjectId, title: 'Busy', status: 'BLOCKED', stepCount: 1 })]
    store.steps = [step('s1', 'busy', 'RUNNING')]
    const page = await render()

    const rows = page.findAll('[data-testid="summary-task"]')
    const status = (title: string) => rows.find((row) => row.text().includes(title))!.get('[data-testid="status-pill"]').text()
    expect(status('Waiting')).toBe('In progress')
    expect(status('Busy')).toBe('Blocked')
    expect(rows.find((row) => row.text().includes('Busy'))!.get('[data-testid="task-work-session"]').attributes('title')).toBe(
      'A session is working on step 1'
    )
    expect(rows.find((row) => row.text().includes('Waiting'))!.find('[data-testid="task-work-review"]').exists()).toBe(true)
  })

  it('says where the project lives and when it last moved', async () => {
    const page = await render()

    expect(page.get('[data-testid="summary-folder"]').text()).toBe('/work/vega')
    expect(page.text()).toContain('updated')
  })

  it('leads to every page of the project with one link each, in the order of its tabs', async () => {
    const page = await render()

    const links = page.findAll('[data-testid="project-sections"] li a').map((link) => link.attributes('href'))
    expect(links).toEqual(
      ['tasks', 'blueprint', 'knowledge', 'principles', 'diagrams', 'deployment', 'connections', 'settings'].map((tab) => `/projects/vega/${tab}`)
    )
  })

  it('says what waits in the tasks row', async () => {
    const page = await render()

    const row = page.get('[data-testid="section-tasks"]')
    expect(row.get('[data-testid="section-waiting"]').text()).toBe('1 waiting')
    expect(row.text()).toContain('1 task waiting for you, 1 under way')
  })

  it('flags a connection whose credential is missing', async () => {
    vi.mocked(connectionsApi.fetchProjectConnections).mockResolvedValue([
      { id: 'b1', connectionId: 'c1', label: 'gitlab', credentialSetAt: null } as never
    ])
    const page = await render()

    const row = page.get('[data-testid="section-connections"]')
    expect(row.text()).toContain('gitlab, 1 credential missing')
    expect(row.find('[aria-label="Needs attention"]').exists()).toBe(true)
  })

  it('leads the headline with the tasks that wait, and opens them in the Needs me view', async () => {
    const page = await render()

    const lead = page.get('[data-testid="open-waiting"]')
    expect(lead.text()).toBe('Review 1 waiting')
    await lead.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/projects/vega/tasks')
    expect(useProjectTasksStore().view).toBe('needs')
    expect(page.find('[data-testid="open-tasks"]').exists()).toBe(false)
  })

  it('offers plain Open tasks, and no waiting group, when nothing waits', async () => {
    useConsoleStore().tasks = [task('moving', { projectId: 'vega' as ProjectId, title: 'Moving', status: 'IN_PROGRESS' })]
    const page = await render()

    expect(page.find('[data-testid="open-waiting"]').exists()).toBe(false)
    expect(page.findAll('[data-testid="task-group"]').map((group) => group.get('h2').text())).toEqual(['In progress'])
    await page.get('[data-testid="open-tasks"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/projects/vega/tasks')
  })

  it('says so once, with no empty group, when nothing waits and nothing moves', async () => {
    useConsoleStore().tasks = [task('later', { projectId: 'vega' as ProjectId, title: 'Later', status: 'TODO' })]
    const page = await render()

    expect(page.find('[data-testid="task-group"]').exists()).toBe(false)
    expect(page.get('[data-testid="summary-quiet"]').text()).toContain('Nothing waits for you')
  })

  it('says a project that is gone no longer exists', async () => {
    const page = await render('/summary/vanished')

    expect(page.find('[data-testid="project-not-found"]').exists()).toBe(true)
  })
})
