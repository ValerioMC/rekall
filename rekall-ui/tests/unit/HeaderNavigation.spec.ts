import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { defineComponent } from 'vue'
import HeaderNavigation from '@/components/shell/HeaderNavigation.vue'
import { NAV_PAGES } from '@/model/nav-tab'

vi.mock('@/features/vulnerability/api/vulnerabilities.api')

const Blank = defineComponent({ template: '<div />' })

async function mountNavigation() {
  const routes = NAV_PAGES.flatMap((page) =>
    page.routes.map((name) => ({ name, path: name === 'console' ? '/' : `/${name}`, component: Blank }))
  )
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push('/')
  await router.isReady()
  const wrapper = mount(HeaderNavigation, { global: { plugins: [router] }, attachTo: document.body })
  return { router, wrapper }
}

describe('the header navigation', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    setActivePinia(createPinia())
  })

  it('orders history, menu and project in the DOM', async () => {
    const { wrapper } = await mountNavigation()
    const order = ['history-back', 'history-trail-key', 'history-forward', 'nav-menu-trigger', 'header-project-switch']
    const selector = order.map((id) => `[data-testid="${id}"]`).join(', ')

    expect(wrapper.findAll(selector).map((control) => control.attributes('data-testid'))).toEqual(order)
    expect(wrapper.find('[data-testid="home-link"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="header-session-provider"]').exists()).toBe(false)
  })

  it('lets the history arrows and the project switch fold away by the header width, never the trail key or the menu key', async () => {
    const { wrapper } = await mountNavigation()
    const folding = (testId: string) =>
      wrapper.get(`[data-testid="${testId}"]`).element.closest('.rocker-arrows, .header-project-switch') !== null

    expect(folding('history-back')).toBe(true)
    expect(folding('history-forward')).toBe(true)
    expect(folding('header-project-switch')).toBe(true)
    expect(folding('history-trail-key')).toBe(false)
    expect(folding('nav-menu-trigger')).toBe(false)
  })

  it('opens the Projects list from the menu', async () => {
    const { router, wrapper } = await mountNavigation()
    await wrapper.get('[data-testid="nav-menu-trigger"]').trigger('click')
    await wrapper.get('[data-testid="nav-menu-list"] a[href="/projects"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('projects')
  })

  it('folds the menu back on a press outside it', async () => {
    const { wrapper } = await mountNavigation()
    await wrapper.get('[data-testid="nav-menu-trigger"]').trigger('click')
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await flushPromises()
    expect(wrapper.find('[data-testid="nav-menu-list"]').exists()).toBe(false)
  })
})
