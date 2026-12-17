/* eslint-disable vue/one-component-per-file -- a screen and a shell are all the harness needs */
import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import ConsoleHeader from '@/components/console/ConsoleHeader.vue'
import ConsoleHeaderHost from '@/components/console/ConsoleHeaderHost.vue'
import AppCatalogHeader from '@/features/catalog/components/AppCatalogHeader.vue'
import { mountWithHeaderChrome } from './support/mountWithHeaderChrome'

const Blank = defineComponent({ template: '<div />' })

describe('the persistent console header', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('keeps its own bar while the screens that name its anchor come and go', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:any(.*)', component: Blank }] })
    await router.push('/')
    const screen = ref<'vega' | 'orion' | null>('vega')
    const Shell = defineComponent({
      setup: () => () => [
        h(ConsoleHeaderHost),
        screen.value ? h(ConsoleHeader, { anchor: `project:${screen.value}`, key: screen.value }) : null
      ]
    })
    const wrapper = mountWithHeaderChrome(Shell, { global: { plugins: [router], stubs: { HeaderStatus: true } } })
    const tools = () => document.querySelector('#app-header-actions [data-testid="tags-trigger"]')
    await flushPromises()
    const bar = tools()
    expect(bar).not.toBeNull()
    expect(document.querySelector('[data-testid="anchor-trigger"]')).toBeNull()

    screen.value = 'orion'
    await flushPromises()
    expect(tools()).toBe(bar)

    screen.value = null
    await flushPromises()
    expect(tools()).toBe(bar)
    wrapper.unmount()
  })

  it('steps aside for a screen with its own header and waits until it finishes leaving', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/projects', component: Blank },
        { path: '/security', meta: { customHeader: true }, component: Blank }
      ]
    })
    await router.push('/projects')
    const catalogHeaderMounted = ref(false)
    const Shell = defineComponent({
      setup: () => () => [
        h(ConsoleHeaderHost),
        catalogHeaderMounted.value ? h(AppCatalogHeader, { title: 'Security' }) : null
      ]
    })
    const wrapper = mountWithHeaderChrome(Shell, { global: { plugins: [router], stubs: { HeaderStatus: true } } })
    const tools = () => document.querySelector('#app-header-actions [data-testid="tags-trigger"]')
    expect(tools()).not.toBeNull()

    await router.push('/security')
    catalogHeaderMounted.value = true
    await flushPromises()
    expect(tools()).toBeNull()
    expect(document.querySelector('#app-header-extra')?.textContent).toContain('Security')

    await router.push('/projects')
    await flushPromises()
    expect(tools()).toBeNull()

    catalogHeaderMounted.value = false
    await flushPromises()
    expect(tools()).not.toBeNull()
    wrapper.unmount()
  })
})
