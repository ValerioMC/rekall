import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import * as api from '@/features/connection/api/connections.api'
import ConnectionsPage from '@/features/connection/components/ConnectionsPage.vue'
import { useConnectionSheetStore } from '@/features/connection/store/connectionSheet.store'
import { useConsoleStore } from '@/stores/console.store'
import { mountWithHeaderChrome } from '../../support/mountWithHeaderChrome'
import { ACME, GLOBEX, aBinding, aDetail, aKindedConnection } from '../../support/connectionFixture'
import type { Company, Project } from '@/features/catalog/model/catalog'
import type { ProjectConnection } from '@/features/connection/model/connection'
import type { ConnectionId, ProjectConnectionId, ProjectId } from '@/model/branded'

vi.mock('@/features/connection/api/connections.api')

const ALL = [
  aKindedConnection('jira', 'JIRA', { companyIds: [ACME] }),
  aKindedConnection('platform', 'GITLAB', { rootPath: 'platform', companyIds: [ACME, GLOBEX], projectCount: 1 }),
  aKindedConnection('prod', 'KUBERNETES', { baseUrl: null, kubeContext: 'prod', companyIds: [GLOBEX], credentialSetAt: null })
]

let pinia: Pinia
let router: Router
let wrapper: VueWrapper | null = null

async function render(path = '/connections'): Promise<VueWrapper> {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/connections/:id?', name: 'connections', component: ConnectionsPage }, { path: '/:p(.*)*', component: { template: '<div />' } }]
  })
  await router.push(path)
  const consoleStore = useConsoleStore()
  consoleStore.companies = [
    { id: ACME, name: 'Acme' },
    { id: GLOBEX, name: 'Globex' }
  ] as unknown as Company[]
  consoleStore.projects = [{ id: 'p-billing' as ProjectId, title: 'Billing', companyId: ACME, status: 'ACTIVE' }] as unknown as Project[]
  wrapper = mountWithHeaderChrome(ConnectionsPage, { global: { plugins: [pinia, router] } }) as unknown as VueWrapper
  await flushPromises()
  return wrapper
}

function rowTitles(page: VueWrapper): string[] {
  return page.findAll('[data-testid="connection-row"]').map((row) => row.get('[data-testid="connection-name"]').text())
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  vi.mocked(api.fetchConnections).mockResolvedValue(ALL)
  vi.mocked(api.fetchConnectionAccess).mockResolvedValue([])
  vi.mocked(api.fetchConnection).mockImplementation(async (id) => {
    const found = ALL.find((connection) => connection.id === id)!
    return aDetail(found, id === 'platform' ? [aBinding('p-billing', ACME, { title: 'Billing', bindingLabel: 'platform', target: 'platform/billing' })] : [])
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

function systemLines(page: VueWrapper): string[] {
  return page.findAll('[role="tab"]').map((tab) => tab.text())
}

describe('the Connections pane', () => {
  it('opens on one connection of the first system, beside the others of its kind only', async () => {
    const page = await render()

    expect(rowTitles(page)).toEqual(['The prod'])
    expect(page.get('[data-testid="connection-detail-title"]').text()).toBe('The prod')
    expect(page.get('[data-testid="connection-row"]').attributes('aria-current')).toBe('true')
    expect(router.currentRoute.value.fullPath).toBe('/connections/prod')
  })

  it('says for each system how many there are and what waits', async () => {
    const page = await render()

    expect(systemLines(page)).toEqual([
      expect.stringMatching(/^Kubernetes\s*1 cluster\s*1 waiting$/),
      expect.stringMatching(/^GitLab\s*1 instance$/),
      expect.stringMatching(/^GitHub\s*None yet$/),
      expect.stringMatching(/^Jira\s*1 site$/),
      expect.stringMatching(/^Confluence\s*None yet$/),
      expect.stringMatching(/^Grafana\s*None yet$/)
    ])
  })

  it('opens another system on its first connection', async () => {
    const page = await render()

    await page.get('[data-testid="system-JIRA"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/connections/jira')
    expect(page.get('[data-testid="system-JIRA"]').attributes('aria-selected')).toBe('true')
    expect(rowTitles(page)).toEqual(['The jira'])
  })

  it('walks the systems with the arrow keys without opening them', async () => {
    const page = await render()
    const tab = page.get('[data-testid="system-KUBERNETES"]')
    ;(tab.element as HTMLElement).focus()

    await tab.trigger('keydown', { key: 'ArrowLeft' })

    expect(document.activeElement).toBe(page.get('[data-testid="system-GRAFANA"]').element)
    expect(router.currentRoute.value.fullPath).toBe('/connections/prod')
  })

  it('says what a system with no connection needs, and creates one of it', async () => {
    const page = await render()

    await page.get('[data-testid="system-GRAFANA"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/connections?kind=GRAFANA')
    expect(page.get('[data-testid="connections-empty"]').text()).toContain('No Grafana instance yet')
    expect(page.get('[data-testid="connection-needs"]').text()).toContain('Self-signed ones can be accepted')
    await page.get('[data-testid="new-connection"]').trigger('click')
    expect(useConnectionSheetStore().request).toEqual({ connection: null, kind: 'GRAFANA', companyIds: [] })
  })

  it('narrows the list and the counts to the company in the URL', async () => {
    const page = await render(`/connections?company=${GLOBEX}&kind=GITLAB`)

    expect(rowTitles(page)).toEqual(['The platform'])
    expect(systemLines(page)[3]).toMatch(/None shared/)
    expect(router.currentRoute.value.fullPath).toBe(`/connections/platform?company=${GLOBEX}`)
  })

  it('keeps the open connection when the company chosen shares it, and leaves it when not', async () => {
    const page = await render('/connections/platform')

    await page.get('[data-testid="company-filter"] select').setValue(GLOBEX)
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe(`/connections/platform?company=${GLOBEX}`)

    await router.push('/connections/jira')
    await page.get('[data-testid="company-filter"] select').setValue(GLOBEX)
    await flushPromises()
    expect(page.get('[data-testid="connections-empty-filtered"]').text()).toContain('No Jira site is shared with Globex')

    await page.get('[data-testid="empty-clear-company"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/connections/jira')
  })

  it('shows the selected connection with who it is shared with, every company, and where it is bound', async () => {
    const page = await render('/connections/platform')

    expect(page.get('[data-testid="connection-detail-title"]').text()).toBe('The platform')
    expect(page.get('[data-testid="connection-root-path-value"]').text()).toBe('platform')
    const companies = page.findAll('[data-testid="sharing-company"]')
    expect(companies.map((company) => company.get('p').text())).toEqual(['Acme', 'Globex'])
    expect(page.get('[data-testid="sharing-heading"]').text()).toBe('Used by 1 project')
    expect(companies[0]?.get('[data-testid="sharing-binding"]').text()).toContain('platform/billing')
    expect(companies[1]?.text()).toContain('This company has no active project to use it.')
  })

  it('says there is nothing to check when no credential is stored, and offers to add one', async () => {
    const page = await render('/connections/prod')

    expect(page.get('[data-testid="credential-none-note"]').text()).toContain('Sessions cannot reach The prod until one is added.')
    expect(page.find('[data-testid="check-connection"]').exists()).toBe(false)
    expect(page.get('[data-testid="replace-credential"]').text()).toBe('Add kubeconfig')
  })

  it('asks before it unbinds a project and does nothing when asked to cancel', async () => {
    vi.mocked(api.fetchProjectConnections).mockResolvedValue([])
    const page = await render('/connections/platform')

    await page.get('[data-testid="unbind-binding"]').trigger('click')
    expect(page.text()).toContain('Unbind Billing?')
    await page.get('[data-testid="sharing-binding"] button:last-child').trigger('click')

    expect(api.unbindConnection).not.toHaveBeenCalled()
    expect(page.find('[data-testid="unbind-binding"]').exists()).toBe(true)
  })

  it('shows every company that uses it even when the list is filtered to one', async () => {
    const page = await render(`/connections/platform?company=${ACME}`)

    expect(page.findAll('[data-testid="sharing-company"]')).toHaveLength(2)
  })

  it('says a connection that is gone no longer exists', async () => {
    const page = await render('/connections/vanished')

    expect(page.get('[data-testid="connection-not-found"]').text()).toContain('no longer exists')
  })

  it('opens an empty workspace on the first system, with all six to choose from', async () => {
    vi.mocked(api.fetchConnections).mockResolvedValue([])
    const page = await render()

    expect(page.findAll('[role="tab"]')).toHaveLength(6)
    expect(page.get('[data-testid="connections-empty"]').text()).toContain('No cluster yet')
    await page.get('[data-testid="system-GITHUB"]').trigger('click')
    await flushPromises()
    await page.get('[data-testid="new-connection"]').trigger('click')

    expect(useConnectionSheetStore().request).toEqual({ connection: null, kind: 'GITHUB', companyIds: [] })
  })

  it('says the list could not be read and tries again', async () => {
    vi.mocked(api.fetchConnections).mockRejectedValueOnce(new Error('offline'))
    const page = await render()

    expect(page.get('[data-testid="connections-error"]').text()).toContain('did not load')
    await page.get('[data-testid="retry-load"]').trigger('click')
    await flushPromises()

    expect(rowTitles(page)).toEqual(['The prod'])
  })

  it('unbinds a project from the uses of the connection', async () => {
    const binding: ProjectConnection = {
      id: 'b-platform' as ProjectConnectionId,
      connectionId: 'platform' as ConnectionId,
      projectId: 'p-billing' as ProjectId,
      kind: 'GITLAB',
      label: 'platform',
      title: 'The platform',
      baseUrl: null,
      kubeContext: null,
      target: 'platform/billing',
      taskManager: false,
      credentialSetAt: null
    }
    vi.mocked(api.fetchProjectConnections).mockResolvedValue([binding])
    vi.mocked(api.unbindConnection).mockResolvedValue()
    const page = await render('/connections/platform')

    await page.get('[data-testid="unbind-binding"]').trigger('click')
    await page.get('[data-testid="unbind-binding-confirm"]').trigger('click')
    await flushPromises()

    expect(api.unbindConnection).toHaveBeenCalledWith('p-billing', 'b-platform')
  })

  it('binds a project of the company from the uses of the connection, with the target typed', async () => {
    vi.mocked(api.fetchProjectConnections).mockResolvedValue([])
    vi.mocked(api.bindConnection).mockResolvedValue({
      id: 'b-new' as ProjectConnectionId,
      connectionId: 'platform' as ConnectionId,
      projectId: 'p-billing' as ProjectId,
      kind: 'GITLAB',
      label: 'platform',
      title: 'The platform',
      baseUrl: null,
      kubeContext: null,
      target: 'platform/billing',
      taskManager: false,
      credentialSetAt: null
    })
    const page = await render('/connections/jira')

    await page.get('[data-testid="bind-project"]').trigger('click')
    expect(page.get('[data-testid="binder-submit"]').attributes('disabled')).toBeDefined()
    await page.get('[data-testid="project-binder"] select').setValue('p-billing')
    await page.get('[data-testid="binder-target"]').setValue(' ENG ')
    await page.get('[data-testid="project-binder"]').trigger('submit')
    await flushPromises()

    expect(api.bindConnection).toHaveBeenCalledWith('p-billing', 'jira', { target: 'ENG' })
    expect(page.find('[data-testid="project-binder"]').exists()).toBe(false)
  })

  it('offers no project to bind where the company has none', async () => {
    const page = await render('/connections/prod')

    expect(page.get('[data-testid="bind-project"]').attributes('disabled')).toBeDefined()
  })

  it('deletes after stating what goes with it, then opens the next one of the system', async () => {
    vi.mocked(api.fetchConnections).mockResolvedValue([...ALL, aKindedConnection('spare', 'GITLAB')])
    vi.mocked(api.fetchConnection).mockImplementation(async (id) => aDetail(aKindedConnection(id, 'GITLAB'), id === 'platform' ? [aBinding('p-billing', ACME)] : []))
    vi.mocked(api.deleteConnection).mockResolvedValue({ unboundProjects: 1 })
    const page = await render('/connections/platform')

    await page.get('[data-testid="delete-connection"]').trigger('click')
    expect(page.text()).toContain('Unbinds from ')
    const confirm = Array.from(document.body.querySelectorAll('button')).find((button) => button.textContent?.includes('Delete and unbind 1 project'))
    confirm?.click()
    await flushPromises()

    expect(api.deleteConnection).toHaveBeenCalledWith('platform')
    expect(router.currentRoute.value.params.id).toBe('spare')
    expect(page.get('[data-testid="connection-detail-title"]').text()).toBe('The spare')
  })

  it('stays on the system when its last connection is deleted', async () => {
    vi.mocked(api.deleteConnection).mockResolvedValue({ unboundProjects: 0 })
    const page = await render('/connections/jira')

    await page.get('[data-testid="delete-connection"]').trigger('click')
    Array.from(document.body.querySelectorAll('button')).find((button) => button.textContent?.trim().startsWith('Delete connection'))?.click()
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/connections?kind=JIRA')
    expect(page.get('[data-testid="connections-empty"]').text()).toContain('No Jira site yet')
  })

  it('keeps the way back to the project that sent the reader here', async () => {
    const page = await render('/connections?company=' + ACME + '&returnTo=/projects/p-billing')

    expect(page.get('[data-testid="back-link"]').text()).toContain('Back to Billing')
    expect(page.get('[data-testid="back-link"]').attributes('href')).toBe('/projects/p-billing')
  })

  it('ignores a way back that leaves the app', async () => {
    const page = await render('/connections?returnTo=https://evil.example.com')

    expect(page.find('[data-testid="back-link"]').exists()).toBe(false)
  })

  it('starts a new connection shared with the company the list is narrowed to', async () => {
    const page = await render(`/connections?company=${GLOBEX}`)

    await page.get('[data-testid="new-connection"]').trigger('click')

    expect(useConnectionSheetStore().request?.companyIds).toEqual([GLOBEX])
  })

  it('gives the one amber key to the credential while the open connection has none', async () => {
    const page = await render('/connections/prod')
    expect(page.get('[data-testid="new-connection"]').classes()).not.toContain('key-gold')
    expect(page.get('[data-testid="replace-credential"]').classes()).toContain('key-gold')

    await router.push('/connections/platform')
    await flushPromises()
    expect(page.get('[data-testid="new-connection"]').classes()).toContain('key-gold')
  })

  it('names the project once and dims what its paths share', async () => {
    vi.mocked(api.fetchConnection).mockResolvedValue(
      aDetail(ALL[1]!, [
        aBinding('p-billing', ACME, { title: 'Billing', bindingLabel: 'api', target: 'platform/billing/api' }),
        aBinding('p-billing', ACME, { title: 'Billing', bindingLabel: 'all' })
      ])
    )
    const page = await render('/connections/platform')

    expect(page.get('[data-testid="sharing-panel"]').findAll('a')).toHaveLength(1)
    const rows = page.findAll('[data-testid="sharing-binding"]')
    expect(rows[0]!.text()).toContain('platform/billing/api')
    expect(rows[1]!.text()).toContain('Everything under platform')
  })
})
