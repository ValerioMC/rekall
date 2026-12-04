import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import ProjectListPage from '@/features/catalog/components/ProjectListPage.vue'
import { useConsoleStore } from '@/stores/console.store'
import { project, step, task } from '../project/project-task-fixtures'
import type { Company } from '@/features/catalog/model/catalog'
import type { CompanyId, ProjectId } from '@/model/branded'

const ACME = 'c-1' as CompanyId
const GLOBEX = 'c-2' as CompanyId

let pinia: Pinia
let router: Router
let wrapper: VueWrapper | null = null

async function render(): Promise<VueWrapper> {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/companies/:id?', name: 'companies', component: { template: '<div />' } },
      { path: '/summary/:id', name: 'project-summary', component: { template: '<div />' } },
      { path: '/review/:key?', name: 'review', component: { template: '<div />' } },
      { path: '/:p(.*)*', component: { template: '<div />' } }
    ]
  })
  wrapper = mount(ProjectListPage, { global: { plugins: [pinia, router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

function seed(): void {
  const store = useConsoleStore()
  store.isLoading = false
  store.companies = [
    { id: ACME, name: 'Acme', logoImageVersion: null } as unknown as Company,
    { id: GLOBEX, name: 'Globex', logoImageVersion: null } as unknown as Company
  ]
  store.projects = [
    project('vega', 'Vega', { companyId: ACME, companyName: 'Acme', updatedAt: '2026-09-20T09:00:00Z' }),
    project('orion', 'Orion', { companyId: ACME, companyName: 'Acme', updatedAt: '2026-09-20T10:00:00Z' }),
    project('old', 'Old', { companyId: ACME, companyName: 'Acme', status: 'ARCHIVED', updatedAt: '2026-09-19T10:00:00Z' }),
    project('nebula', 'Nebula', { companyId: GLOBEX, companyName: 'Globex', updatedAt: '2026-09-20T11:00:00Z' })
  ]
  store.tasks = [
    task('t-1', { projectId: 'orion' as ProjectId, reviewActive: true, reviewState: 'CLAIMED' }),
    task('t-2', { projectId: 'vega' as ProjectId, status: 'IN_PROGRESS', stepCount: 1 })
  ]
  store.steps = [step('s-1', 't-2', 'RUNNING')]
  store.timeEntries = []
}

function titles(page: VueWrapper): string[] {
  return page.findAll('[data-testid="project-title"]').map((el) => el.text())
}

function bandNames(page: VueWrapper): string[] {
  return page.findAll('[data-testid="company-band-link"]').map((link) => link.text())
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('the All projects pane', () => {
  it('groups unarchived projects into company bands by default, with review-waiting companies first and anchor chips', async () => {
    seed()
    const page = await render()

    expect(page.text()).toContain('3 projects in 2 companies')
    expect(page.get('[data-testid="figure-strip"]').text()).toContain('To review1')
    expect(bandNames(page)).toEqual(['Acme', 'Globex'])
    expect(titles(page)).toEqual(['Orion', 'Vega', 'Nebula'])

    const headers = page.findAll('[data-testid="company-band-header"]')
    expect(headers[0]!.get('[data-testid="company-band-count"]').text()).toBe('2 projects')
    expect(headers[0]!.get('[data-testid="company-band-reviewing"]').text()).toContain('1 to review')
    expect(headers[0]!.find('[data-testid="company-band-session"]').exists()).toBe(true)
    expect(headers[1]!.get('[data-testid="company-band-count"]').text()).toBe('1 project')
    expect(headers[1]!.find('[data-testid="company-band-reviewing"]').exists()).toBe(false)

    const anchors = page.findAll('[data-testid="project-row"] [data-testid="anchor-chip"]').map((chip) => chip.text())
    expect(anchors).toEqual(['project:orion', 'project:vega', 'project:nebula'])
  })

  it('leads with Review as the one amber action while work waits, and with New project when nothing does', async () => {
    seed()
    const page = await render()

    expect(page.get('[data-testid="open-review"]').text()).toBe('Review 1')
    expect(page.get('[data-testid="new-project"]').classes()).not.toContain('key-gold')
    await page.get('[data-testid="open-review"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/review')

    wrapper?.unmount()
    useConsoleStore().tasks = []
    const quiet = await render()
    expect(quiet.find('[data-testid="open-review"]').exists()).toBe(false)
    expect(quiet.get('[data-testid="new-project"]').classes()).toContain('key-gold')
  })

  it('says a project is paused under its name instead of beside it, and names no status when the list is filtered by one', async () => {
    seed()
    const store = useConsoleStore()
    store.projects = store.projects.map((one) => (one.id === 'vega' ? { ...one, status: 'PAUSED' as const } : one))
    const page = await render()

    expect(page.get('[data-testid="project-status"]').text()).toBe('Paused')

    await page.get('[data-testid="segment-PAUSED"]').trigger('click')
    expect(page.find('[data-testid="project-status"]').exists()).toBe(false)
  })

  it('links each company band header to that company pane', async () => {
    seed()
    const page = await render()

    await page.findAll('[data-testid="company-band-link"]')[1]!.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe(`/companies/${GLOBEX}`)
  })

  it('collapses and expands a company band while keeping its header signals visible', async () => {
    seed()
    const page = await render()

    const acmeToggle = page.findAll('[data-testid="company-band-toggle"]')[0]!
    expect(acmeToggle.attributes('aria-expanded')).toBe('true')

    await acmeToggle.trigger('click')
    expect(acmeToggle.attributes('aria-expanded')).toBe('false')
    expect(titles(page)).toEqual(['Nebula'])
    expect(page.findAll('[data-testid="company-band-header"]')[0]!.find('[data-testid="company-band-session"]').exists()).toBe(true)

    await acmeToggle.trigger('click')
    expect(acmeToggle.attributes('aria-expanded')).toBe('true')
    expect(titles(page)).toEqual(['Orion', 'Vega', 'Nebula'])
  })

  it('switches between By company and Flat views without losing company ownership at narrow widths', async () => {
    seed()
    const page = await render()

    await page.get('[data-testid="segment-flat"]').trigger('click')

    expect(page.findAll('[data-testid="company-band-header"]')).toHaveLength(0)
    expect(titles(page)).toEqual(['Orion', 'Nebula', 'Vega'])
    const companyCells = page.findAll('[data-testid="project-company"]')
    expect(companyCells.every((el) => el.find('[data-testid="company-mark-initial"]').exists())).toBe(true)
    expect(companyCells.map((el) => el.get('.truncate').text())).toEqual(['Acme', 'Globex', 'Acme'])
    expect(page.findAll('[data-testid="project-company-caption"]').map((el) => el.text())).toEqual(['Acme', 'Globex', 'Acme'])

    await page.get('[data-testid="sort-company"]').trigger('click')
    expect(page.findAll('[data-testid="project-company"] .truncate').map((el) => el.text())).toEqual(['Acme', 'Acme', 'Globex'])

    await page.get('[data-testid="segment-grouped"]').trigger('click')
    expect(bandNames(page)).toEqual(['Acme', 'Globex'])
  })

  it('surfaces live session state on active project rows with screen-reader text and pulsing session-orb', async () => {
    seed()
    const page = await render()

    const rows = page.findAll('[data-testid="project-row"]')
    expect(rows[0]!.find('[data-testid="project-session"]').exists()).toBe(false)
    expect(rows[1]!.get('[data-testid="project-session"]').text()).toContain('A session is working')
    expect(rows[1]!.get('[data-testid="project-session"]').classes()).toContain('session-orb')
    expect(rows[2]!.find('[data-testid="project-session"]').exists()).toBe(false)

    const acmeHeader = page.findAll('[data-testid="company-band-header"]')[0]!
    expect(acmeHeader.get('[data-testid="company-band-session-orb"]').classes()).toContain('session-orb')
  })

  it('handles rapid fold/unfold, status filter switches and view-mode toggles without ghost rows', async () => {
    seed()
    const page = await render()

    const acmeToggle = page.findAll('[data-testid="company-band-toggle"]')[0]!
    await acmeToggle.trigger('click')
    await acmeToggle.trigger('click')
    await acmeToggle.trigger('click')
    expect(acmeToggle.attributes('aria-expanded')).toBe('false')
    expect(acmeToggle.get('svg').classes()).not.toContain('rotate-90')
    expect(titles(page)).toEqual(['Nebula'])
    expect(page.findAll('[data-testid="company-band-header"]')[0]!.get('[data-testid="company-band-session-orb"]').classes()).toContain('session-orb')

    await acmeToggle.trigger('click')
    expect(acmeToggle.attributes('aria-expanded')).toBe('true')
    expect(acmeToggle.get('svg').classes()).toContain('rotate-90')
    expect(titles(page)).toEqual(['Orion', 'Vega', 'Nebula'])

    await page.get('[data-testid="segment-ARCHIVED"]').trigger('click')
    await page.get('[data-testid="segment-PAUSED"]').trigger('click')
    expect(page.get('[data-testid="projects-empty"]').text()).toContain('No paused project')
    await page.get('[data-testid="segment-ALL"]').trigger('click')
    expect(titles(page)).toEqual(['Orion', 'Vega', 'Nebula'])

    await page.get('[data-testid="segment-flat"]').trigger('click')
    await page.get('[data-testid="segment-grouped"]').trigger('click')
    await page.get('[data-testid="segment-flat"]').trigger('click')
    expect(page.findAll('[data-testid="company-band-header"]')).toHaveLength(0)
    expect(titles(page)).toEqual(['Orion', 'Nebula', 'Vega'])

    await page.get('[data-testid="segment-grouped"]').trigger('click')
    expect(bandNames(page)).toEqual(['Acme', 'Globex'])
    expect(titles(page)).toEqual(['Orion', 'Vega', 'Nebula'])
  })

  it('lists archived projects only under their own status', async () => {
    seed()
    const page = await render()

    await page.get('[data-testid="segment-ARCHIVED"]').trigger('click')

    expect(bandNames(page)).toEqual(['Acme'])
    expect(titles(page)).toEqual(['Old'])
    expect(page.get('[data-testid="project-title"]').classes()).toContain('text-filed')
  })

  it('applies Night Ledger company identity rails, amber review emphasis, and recessed composition tracks', async () => {
    seed()
    useConsoleStore().tasks.push(task('t-3', { projectId: 'orion' as ProjectId, status: 'DONE', acceptedAt: '2026-09-20T09:00:00Z' }))
    const page = await render()

    const headers = page.findAll('[data-testid="company-band-header"]')
    expect(headers[0]!.classes()).toContain('bg-surface-raised')
    expect(headers[0]!.get('[data-testid="company-band-rail"]').attributes('style')).toContain('var(--color-identity-')
    expect(headers[1]!.get('[data-testid="company-band-rail"]').attributes('style')).toContain('var(--color-identity-')

    const rows = page.findAll('[data-testid="project-row"]')
    expect(rows[0]!.get('[data-testid="project-reviewing"] span').classes()).toContain('bg-accent-soft')
    expect(rows[0]!.get('[data-testid="project-reviewing"] span').classes()).toContain('text-accent-strong')
    expect(rows[1]!.get('[data-testid="project-reviewing"] span').classes()).toContain('text-text-subtle')

    const bar = rows[0]!.get('[data-testid="project-composition"]')
    expect(bar.classes()).toContain('bg-canvas')
    expect(bar.classes()).toContain('border-border')
    expect(bar.attributes('aria-label')).toContain('1 filed')
    expect(bar.findAll('span')[0]!.attributes('style')).toContain('var(--color-filed)')
  })

  it('reorders projects inside bands and band order by the column pressed, and turns it round when pressed again', async () => {
    seed()
    const page = await render()

    await page.get('[data-testid="sort-title"]').trigger('click')
    expect(bandNames(page)).toEqual(['Globex', 'Acme'])
    expect(titles(page)).toEqual(['Nebula', 'Orion', 'Vega'])

    await page.get('[data-testid="sort-title"]').trigger('click')
    expect(bandNames(page)).toEqual(['Acme', 'Globex'])
    expect(titles(page)).toEqual(['Vega', 'Orion', 'Nebula'])
  })

  it('opens a project\'s summary from its row', async () => {
    seed()
    const page = await render()

    await page.get('[data-testid="project-link"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/summary/orion')
  })

  it('asks before deleting a project with its owning company', async () => {
    seed()
    const page = await render()

    const deleteButton = page.get('[data-testid="delete-project"]')
    expect(deleteButton.attributes('aria-label')).toBe('Delete Orion (Acme)')
    await deleteButton.trigger('click')

    expect(document.body.textContent).toContain('Delete Orion?')
    expect(document.body.textContent).toContain('Under Acme.')
  })

  it('exposes semantic table roles, aria-sort, inset focus rings, enriched row labels and accessible loading', async () => {
    const store = useConsoleStore()
    store.isLoading = true
    store.companies = [{ id: ACME, name: 'Acme', logoImageVersion: null } as unknown as Company]
    const loadingPage = await render()
    const loading = loadingPage.get('[data-testid="projects-loading"]')
    expect(loading.attributes('role')).toBe('status')
    expect(loading.attributes('aria-busy')).toBe('true')
    loadingPage.unmount()

    seed()
    const page = await render()
    expect(page.find('[role="table"][aria-label="Projects"]').exists()).toBe(true)
    expect(page.findAll('[role="rowgroup"][aria-label="Acme"]')).toHaveLength(1)

    const reviewHeader = page.get('[data-testid="sort-review"]').element.parentElement!
    const titleHeader = page.get('[data-testid="sort-title"]').element.parentElement!
    expect(reviewHeader.getAttribute('aria-sort')).toBe('descending')
    expect(titleHeader.getAttribute('aria-sort')).toBe('none')

    await page.get('[data-testid="sort-title"]').trigger('click')
    expect(titleHeader.getAttribute('aria-sort')).toBe('ascending')
    expect(reviewHeader.getAttribute('aria-sort')).toBe('none')

    const links = page.findAll('[data-testid="project-link"]')
    expect(links.every((link) => link.classes().includes('focus-ring-inset'))).toBe(true)
    expect(links.map((link) => link.attributes('aria-label'))).toEqual([
      'Open Nebula',
      'Open Orion, 1 to review',
      'Open Vega, session working'
    ])
  })

  it('truncates long company and project names cleanly and lets filtered empty states reset to All', async () => {
    const store = useConsoleStore()
    const longCompany = 'A Very Long Enterprise Holding Company Name Beyond Sixty Characters'
    const longProject = 'A Very Long Cross-Company Platform Redesign Project Title Beyond Sixty Characters'
    store.isLoading = false
    store.companies = [{ id: ACME, name: longCompany, logoImageVersion: null } as unknown as Company]
    store.projects = [project('long', longProject, { companyId: ACME, companyName: longCompany, updatedAt: '2026-09-20T10:00:00Z' })]
    store.tasks = []
    store.steps = []
    store.timeEntries = []

    const page = await render()
    const companyLink = page.get('[data-testid="company-band-link"]')
    expect(companyLink.classes()).toContain('truncate')
    expect(companyLink.attributes('title')).toBe(longCompany)

    const projectTitle = page.get('[data-testid="project-title"]')
    expect(projectTitle.classes()).toContain('truncate')
    expect(projectTitle.attributes('title')).toBe(longProject)

    await page.get('[data-testid="segment-ARCHIVED"]').trigger('click')
    expect(page.get('[data-testid="projects-empty"]').text()).toContain('No archived project')
    await page.get('[data-testid="reset-status-filter"]').trigger('click')
    expect(titles(page)).toEqual([longProject])
  })

  it('offers a company first where there is none to hold a project', async () => {
    const store = useConsoleStore()
    store.isLoading = false
    const page = await render()

    expect(page.text()).toContain('Nothing here yet')
    expect(page.get('[data-testid="new-project"]').attributes('disabled')).toBeDefined()
  })
})
