import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { defineComponent } from 'vue'
import AppNavMenu from '@/components/console/AppNavMenu.vue'
import { NAV_PAGES, activePageIn, alertLabel, alertTone, viewsOf } from '@/model/nav-tab'
import { useVulnerabilityStore } from '@/features/vulnerability/store/vulnerability.store'
import { useConsoleStore } from '@/stores/console.store'
import { router as consoleRouter } from '@/router'
import { exposure } from './features/vulnerability/fixtures'
import { taskFixture } from './support/taskFixture'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskId } from '@/model/branded'

vi.mock('@/features/vulnerability/api/vulnerabilities.api')

const Blank = defineComponent({ template: '<div />' })

function routerAt(): Router {
  const names = NAV_PAGES.flatMap((page) => page.routes.map((name) => ({ name, path: name === 'console' ? '/' : `/${name}` })))
  return createRouter({ history: createMemoryHistory(), routes: names.map((route) => ({ ...route, component: Blank })) })
}

function handedIn(id: string): Task {
  return { ...taskFixture(id as TaskId), reviewActive: true, reviewState: 'CLAIMED' }
}

async function mountMenu(path: string) {
  const router = routerAt()
  await router.push(path)
  await router.isReady()
  const wrapper = mount(AppNavMenu, { global: { plugins: [router] }, attachTo: document.body })
  return { wrapper, router }
}

describe('the screen menu', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    setActivePinia(createPinia())
  })

  it('names the page on display on its key and opens one row per page, saying what each holds', async () => {
    const { wrapper } = await mountMenu('/calendar')
    const trigger = wrapper.get('[data-testid="nav-menu-trigger"]')
    expect(trigger.get('[data-testid="nav-menu-label"]').text()).toBe('Time')
    expect(trigger.attributes('aria-label')).toBe('Screens: Time')

    await trigger.trigger('click')
    await flushPromises()

    const items = wrapper.findAll('[data-testid="nav-menu-item"]')
    expect(items.map((item) => item.get('[data-testid="nav-menu-item-name"]').text())).toEqual([
      'Review', 'Projects', 'Time', 'Library', 'Security', 'Settings'
    ])
    expect(items[2]!.text()).toContain('Hours, calendar and provider tokens')
    expect(items[2]!.attributes('aria-current')).toBe('page')
    expect(document.activeElement).toBe(items[2]!.element)
    expect(wrapper.findAll('[role="separator"]')).toHaveLength(1)
  })

  it.each(['/project-summary', '/companies', '/connections'])('selects Projects in the menu on %s', async (path) => {
    const { wrapper } = await mountMenu(path)
    const trigger = wrapper.get('[data-testid="nav-menu-trigger"]')
    expect(trigger.attributes('aria-label')).toBe('Screens: Projects')

    await trigger.trigger('click')
    await flushPromises()

    const active = wrapper.get('[data-testid="nav-menu-list"] [aria-current="page"]')
    expect(active.attributes('href')).toBe('/projects')
    expect(document.activeElement).toBe(active.element)
  })

  it.each([
    ['/review-knowledge', 'Review'],
    ['/provider-report', 'Time'],
    ['/exports', 'Library'],
    ['/claude', 'Library']
  ])('names the page that holds %s', async (path, page) => {
    const { wrapper } = await mountMenu(path)

    expect(wrapper.get('[data-testid="nav-menu-label"]').text()).toBe(page)
  })

  it('closes on Escape and gives the focus back to its key', async () => {
    const { wrapper } = await mountMenu('/')
    await wrapper.get('[data-testid="nav-menu-trigger"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="nav-menu-list"]').trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('[data-testid="nav-menu-list"]').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('[data-testid="nav-menu-trigger"]').element)
  })

  it('sums the alerts of every screen in its key label so folding never hides a warning', async () => {
    useVulnerabilityStore().exposures = [exposure('a', 'p'), exposure('b', 'p', { open: false })]
    const { wrapper } = await mountMenu('/')
    expect(wrapper.get('[data-testid="nav-menu-trigger"]').attributes('aria-label')).toBe(
      'Screens: Projects, 1 need attention: 1 critical advisory reaches your projects'
    )

    await wrapper.get('[data-testid="nav-menu-trigger"]').trigger('click')
    await flushPromises()
    const security = wrapper.findAll('[data-testid="nav-menu-item"]').find((item) => item.text().includes('Security'))
    expect(security?.get('[data-testid="nav-alert-count"]').attributes('aria-label')).toBe('1 critical advisory reaches your projects')
  })

  it('wears only the risk count on the key, because what waits on the reader is the review segment', async () => {
    useConsoleStore().tasks = [handedIn('a'), handedIn('b')]
    useVulnerabilityStore().exposures = [exposure('a', 'p')]
    const { wrapper } = await mountMenu('/projects')

    const onKey = wrapper.get('[data-testid="nav-menu-trigger"]').findAll('[data-testid="nav-alert-count"]')

    expect(onKey).toHaveLength(1)
    expect(onKey[0]!.text()).toBe('1')
    expect(onKey[0]!.attributes('aria-label')).toBe('1 critical advisory reaches your projects')
  })

  it('leaves the key bare when only reviews wait', async () => {
    useConsoleStore().tasks = [handedIn('a')]
    const { wrapper } = await mountMenu('/projects')

    expect(wrapper.get('[data-testid="nav-menu-trigger"]').find('[data-testid="nav-alert-count"]').exists()).toBe(false)
  })

  it('counts the review queue on Review and in the key label', async () => {
    useConsoleStore().tasks = [handedIn('a'), handedIn('b')]
    const { wrapper } = await mountMenu('/projects')
    expect(wrapper.get('[data-testid="nav-menu-trigger"]').attributes('aria-label')).toContain('2 need attention: 2 waiting for your review')

    await wrapper.get('[data-testid="nav-menu-trigger"]').trigger('click')
    await flushPromises()
    const work = wrapper.findAll('[data-testid="nav-menu-item"]').find((item) => item.text().startsWith('Review'))
    expect(work?.get('[data-testid="nav-alert-count"]').attributes('aria-label')).toBe('2 waiting for your review')
  })
})

describe('the menu model', () => {
  it('finds the page on display', () => {
    expect(activePageIn(NAV_PAGES, 'project-detail')?.label).toBe('Projects')
    expect(activePageIn(NAV_PAGES, 'console')?.label).toBe('Projects')
    expect(activePageIn(NAV_PAGES, 'task')?.label).toBe('Projects')
    expect(activePageIn(NAV_PAGES, 'review')?.label).toBe('Review')
    expect(activePageIn(NAV_PAGES, 'review-knowledge')?.label).toBe('Review')
    expect(activePageIn(NAV_PAGES, null)).toBeNull()
  })

  it('keeps every view findable by name, each at an address its page owns', () => {
    expect(viewsOf(NAV_PAGES).map((view) => view.label)).toEqual([
      'Review', 'Review · Knowledge', 'Projects', 'Companies', 'Connections', 'Time', 'Provider tokens',
      'Diagrams', 'Exports', 'Claude files', 'Principles', 'Security', 'Settings'
    ])
    NAV_PAGES.forEach((page) =>
      page.views.forEach((view) => expect(page.routes).toContain(consoleRouter.resolve(view.to).name))
    )
  })

  it('words an alert by what it counts', () => {
    expect(alertLabel('open-vulnerabilities', 3)).toBe('3 critical advisories reach your projects')
    expect(alertLabel('review-queue', 1)).toBe('1 waiting for your review')
    expect(alertLabel(undefined, 2)).toBe('2 need attention')
  })

  it('draws a risk in the danger tone and what waits for the reader in amber', () => {
    expect(alertTone('open-vulnerabilities')).toBe('danger')
    expect(alertTone('review-queue')).toBe('accent')
  })
})
