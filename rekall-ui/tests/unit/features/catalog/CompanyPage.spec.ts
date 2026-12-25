import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import CompanyPage from '@/features/catalog/components/CompanyPage.vue'
import * as connectionsApi from '@/features/connection/api/connections.api'
import { useConnectionSheetStore } from '@/features/connection/store/connectionSheet.store'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useConsoleStore } from '@/stores/console.store'
import { aBinding, aConnection, aDetail } from '../../support/connectionFixture'
import { project, task } from '../project/project-task-fixtures'
import type { Company } from '@/features/catalog/model/catalog'
import type { CompanyId, ProjectId } from '@/model/branded'

vi.mock('@/features/connection/api/connections.api')

const ACME = 'c-1' as CompanyId
const GLOBEX = 'c-2' as CompanyId

let pinia: Pinia
let router: Router
let wrapper: VueWrapper | null = null

const company = (id: CompanyId, name: string, logoImageVersion: string | null = null): Company =>
  ({ id, name, description: 'Robots.', projectCount: 0, taskCount: 0, updatedAt: '2026-10-05T10:00:00Z', logoImageVersion }) as Company

async function render(path = '/companies'): Promise<VueWrapper> {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/companies/:id?', name: 'companies', component: { template: '<div />' } },
      { path: '/summary/:id', name: 'project-summary', component: { template: '<div />' } },
      { path: '/connections/:id?', name: 'connections', component: { template: '<div />' } },
      { path: '/:p(.*)*', component: { template: '<div />' } }
    ]
  })
  await router.push(path)
  await useConnectionsStore().load()
  wrapper = mount(CompanyPage, { global: { plugins: [pinia, router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  vi.mocked(connectionsApi.fetchConnections).mockResolvedValue([])
  const store = useConsoleStore()
  store.isLoading = false
  store.companies = [company(ACME, 'Acme', 'v1'), company(GLOBEX, 'Globex')]
  store.projects = [
    project('vega', 'Vega', { companyId: ACME }),
    project('orion', 'Orion', { companyId: GLOBEX })
  ]
  store.tasks = []
  store.steps = []
  store.timeEntries = []
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('the company pane', () => {
  it('shows the first company when the address names none, with its logo', async () => {
    const page = await render()

    expect(page.get('[data-testid="pane-title"]').text()).toBe('Acme')
    expect(page.find('[data-testid="company-mark-image"] img').attributes('src')).toContain(`/api/companies/${ACME}/logo-image`)
  })

  it('lists only the company\'s projects, with their anchor, semantic table roles and no delete key', async () => {
    const page = await render(`/companies/${GLOBEX}`)

    expect(page.find('[role="table"][aria-label="Projects"]').exists()).toBe(true)
    expect(page.findAll('[data-testid="company-band-header"]')).toHaveLength(0)
    expect(page.findAll('[data-testid="project-row"]')).toHaveLength(1)
    expect(page.get('[data-testid="project-row"]').text()).toContain('Orion')
    expect(page.get('[data-testid="project-row"] [data-testid="anchor-chip"]').text()).toBe('project:orion')
    expect(page.get('[data-testid="project-link"]').classes()).toContain('focus-ring-inset')
    expect(page.find('[data-testid="delete-project"]').exists()).toBe(false)
  })

  it('says a company with no project has none and offers no status filter over nothing', async () => {
    useConsoleStore().projects = []
    const page = await render(`/companies/${ACME}`)

    expect(page.get('[data-testid="projects-empty"]').text()).toContain('No project yet')
    expect(page.find('[data-testid="segment-ALL"]').exists()).toBe(false)
  })

  it('counts what waits for review among the company\'s projects', async () => {
    useConsoleStore().tasks = [task('t-1', { projectId: 'vega' as ProjectId, reviewActive: true, reviewState: 'CLAIMED' })]
    const page = await render()

    expect(page.get('[data-testid="figure-strip"]').text()).toContain('To review1')
  })

  it('lists the connections shared with the company and the projects that use each', async () => {
    const hub = aConnection('hub', { companyIds: [ACME] })
    vi.mocked(connectionsApi.fetchConnections).mockResolvedValue([hub, aConnection('elsewhere', { companyIds: [GLOBEX] })])
    vi.mocked(connectionsApi.fetchConnection).mockResolvedValue(aDetail(hub, [aBinding('vega', ACME, { title: 'Vega' })]))
    const page = await render()

    const rows = page.findAll('[data-testid="company-connection"]')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.text()).toContain('Vega')
    expect(rows[0]!.attributes('href')).toBe('/connections/hub')
    expect(page.get('[data-testid="company-system-GITLAB"] h3').text()).toBe('GitLab')
  })

  it('starts a connection already shared with the company', async () => {
    const page = await render()

    expect(page.find('[data-testid="company-connections-none"]').exists()).toBe(true)
    await page.get('[data-testid="share-connection"]').trigger('click')

    expect(useConnectionSheetStore().request).toEqual({ connection: null, kind: null, companyIds: [ACME] })
  })

  it('says a company that is gone no longer exists', async () => {
    const page = await render('/companies/vanished')

    expect(page.find('[data-testid="company-not-found"]').exists()).toBe(true)
  })
})
