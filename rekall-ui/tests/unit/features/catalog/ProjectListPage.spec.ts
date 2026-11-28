import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import ProjectListPage from '@/features/catalog/components/ProjectListPage.vue'
import { useConsoleStore } from '@/stores/console.store'
import { project, task } from '../project/project-task-fixtures'
import type { Company } from '@/features/catalog/model/catalog'
import type { CompanyId, ProjectId } from '@/model/branded'

const COMPANY = 'c-1' as CompanyId

let pinia: Pinia
let router: Router
let wrapper: VueWrapper | null = null

async function render(): Promise<VueWrapper> {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/summary/:id', name: 'project-summary', component: { template: '<div />' } },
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
  store.companies = [{ id: COMPANY, name: 'Acme' } as unknown as Company]
  store.projects = [
    project('vega', 'Vega', { companyId: COMPANY, companyName: 'Acme' }),
    project('orion', 'Orion', { companyId: COMPANY, companyName: 'Acme' }),
    project('old', 'Old', { companyId: COMPANY, companyName: 'Acme', status: 'ARCHIVED' })
  ]
  store.tasks = [task('t-1', { projectId: 'orion' as ProjectId, reviewActive: true, reviewState: 'CLAIMED' })]
  store.steps = []
  store.timeEntries = []
}

function titles(page: VueWrapper): string[] {
  return page.findAll('[data-testid="project-link"]').map((link) => link.attributes('aria-label')!.replace('Open ', ''))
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
  it('counts the unarchived projects and lists them, the one waiting for review first', async () => {
    seed()
    const page = await render()

    expect(page.text()).toContain('2 projects in 1 company')
    expect(page.get('[data-testid="figure-strip"]').text()).toContain('To review1')
    expect(titles(page)).toEqual(['Orion', 'Vega'])
  })

  it('lists archived projects only under their own status', async () => {
    seed()
    const page = await render()

    await page.get('[data-testid="segment-ARCHIVED"]').trigger('click')

    expect(titles(page)).toEqual(['Old'])
  })

  it('reorders the table by the column pressed, and turns it round when pressed again', async () => {
    seed()
    const page = await render()

    await page.get('[data-testid="sort-title"]').trigger('click')
    expect(titles(page)).toEqual(['Orion', 'Vega'])
    await page.get('[data-testid="sort-title"]').trigger('click')
    expect(titles(page)).toEqual(['Vega', 'Orion'])
  })

  it('opens a project\'s summary from its row', async () => {
    seed()
    const page = await render()

    await page.get('[data-testid="project-link"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/summary/orion')
  })

  it('asks before deleting a project', async () => {
    seed()
    const page = await render()

    await page.get('[data-testid="delete-project"]').trigger('click')

    expect(document.body.textContent).toContain('Delete Orion?')
  })

  it('offers a company first where there is none to hold a project', async () => {
    const store = useConsoleStore()
    store.isLoading = false
    const page = await render()

    expect(page.text()).toContain('Nothing here yet')
    expect(page.get('[data-testid="new-project"]').attributes('disabled')).toBeDefined()
  })
})
