import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import CatalogShell from '@/features/catalog/components/CatalogShell.vue'
import * as connectionsApi from '@/features/connection/api/connections.api'
import { useConnectionSheetStore } from '@/features/connection/store/connectionSheet.store'
import { useConsoleStore } from '@/stores/console.store'
import { aKindedConnection } from '../../support/connectionFixture'
import { project, task } from '../project/project-task-fixtures'
import type { Company } from '@/features/catalog/model/catalog'
import type { CompanyId, ProjectId } from '@/model/branded'

vi.mock('@/features/connection/api/connections.api')
vi.mock('@/composables/useConsoleLiveUpdates', () => ({ useConsoleLiveUpdates: () => undefined }))
vi.mock('@/components/console/ConsoleHeader.vue', () => ({
  default: { props: ['anchor'], template: '<div data-testid="header-anchor">{{ anchor }}</div>' }
}))
vi.mock('@/features/connection/components/ConnectionSheetHost.vue', () => ({ default: { template: '<div />' } }))

const ACME = 'c-1' as CompanyId
const blank = { template: '<div />' }

let pinia: Pinia
let router: Router
let wrapper: VueWrapper | null = null

async function render(path = '/projects'): Promise<VueWrapper> {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/projects', name: 'projects', component: blank },
      { path: '/summary/:id', name: 'project-summary', component: blank },
      { path: '/companies/:id?', name: 'companies', component: blank },
      { path: '/connections/:id?', name: 'connections', component: blank }
    ]
  })
  await router.push(path)
  wrapper = mount(CatalogShell, { global: { plugins: [pinia, router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  vi.mocked(connectionsApi.fetchConnections).mockResolvedValue([
    aKindedConnection('platform', 'GITLAB'),
    aKindedConnection('prod', 'KUBERNETES', { credentialSetAt: null })
  ])
  const store = useConsoleStore()
  store.isLoading = false
  store.companies = [{ id: ACME, name: 'Acme', logoImageVersion: null } as Company]
  store.projects = [project('vega', 'Vega', { companyId: ACME }), project('orion', 'Orion', { companyId: ACME })]
  store.tasks = [task('t-1', { projectId: 'vega' as ProjectId, reviewActive: true, reviewState: 'CLAIMED' })]
  store.steps = []
  store.timeEntries = []
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

function projectNodes(page: VueWrapper): string[] {
  return page.findAll('[data-testid="project-node"]').map((node) => node.text())
}

describe('the catalog tree', () => {
  it('lists all projects, then each company with its review count and its projects', async () => {
    const page = await render()

    expect(page.get('[data-testid="all-projects-node"]').text()).toBe('All projects2')
    expect(page.get('[data-testid="company-reviewing"]').text()).toBe('1')
    expect(projectNodes(page)).toEqual(['Vega1', 'Orion'])
  })

  it('folds a company\'s projects away', async () => {
    const page = await render()

    await page.get('[data-testid="company-node"] [data-testid="tree-twist"]').trigger('click')

    expect(projectNodes(page)).toEqual([])
  })

  it('narrows to what the search finds and says when nothing matches', async () => {
    const page = await render()

    await page.get('[data-testid="tree-find"]').setValue('orion')
    expect(projectNodes(page)).toEqual(['Orion'])
    expect(page.find('[data-testid="all-projects-node"]').exists()).toBe(false)

    await page.get('[data-testid="tree-find"]').setValue('zzz')
    expect(page.get('[data-testid="tree-nothing"]').text()).toContain('Nothing matches “zzz”.')
  })

  it('keeps the connections in one row, with how many there are and how many lack a credential', async () => {
    const page = await render('/connections')

    expect(page.findAll('[data-testid="connection-node"]')).toHaveLength(0)
    expect(page.get('[data-testid="connections-node"]').attributes('aria-current')).toBe('page')
    expect(page.get('[data-testid="connection-branch"]').text()).toContain('1 without a credential')
  })

  it('moves between the connections a search finds with the up and down keys', async () => {
    const page = await render('/connections')
    await page.get('[data-testid="tree-find"]').setValue('the')
    const [first, second] = page.findAll('[data-testid="connection-node"]')
    ;(first!.element as HTMLElement).focus()

    await first!.trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(second!.element)
    await second!.trigger('keydown', { key: 'ArrowUp' })
    expect(document.activeElement).toBe(first!.element)
  })

  it('finds a connection by its kind and leaves the companies out', async () => {
    const page = await render()

    await page.get('[data-testid="tree-find"]').setValue('kubernetes')

    expect(page.findAll('[data-testid="company-node"]')).toHaveLength(0)
    expect(page.findAll('[data-testid="connection-node"]')).toHaveLength(1)
  })

  it('hands the header the anchor of what is in view', async () => {
    const page = await render('/summary/vega')
    expect(page.get('[data-testid="header-anchor"]').text()).toBe('project:vega')

    await router.push(`/companies/${ACME}`)
    await flushPromises()
    expect(page.get('[data-testid="header-anchor"]').text()).toBe('company:Acme')

    await router.push('/projects')
    await flushPromises()
    expect(page.get('[data-testid="header-anchor"]').text()).toBe('')
  })

  it('keeps the navigator and its focused link when switching summaries', async () => {
    const page = await render('/summary/vega')
    const tree = page.get('[data-testid="tree"]').element
    const orion = page.get<HTMLAnchorElement>('[href="/summary/orion"]').element
    orion.focus()

    await router.push('/summary/orion')
    await flushPromises()

    expect(page.get('[data-testid="tree"]').element).toBe(tree)
    expect(document.activeElement).toBe(orion)
    expect(orion.getAttribute('aria-current')).toBe('page')
    expect(page.get('[data-testid="header-anchor"]').text()).toBe('project:orion')
  })

  it('starts a connection from the foot of the tree', async () => {
    const page = await render()

    await page.get('[data-testid="tree-new-connection"]').trigger('click')

    expect(useConnectionSheetStore().request).toEqual({ connection: null, kind: null, companyIds: [] })
  })
})
