import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import ConnectionSheetHost from '@/features/connection/components/ConnectionSheetHost.vue'
import { useConnectionSheetStore } from '@/features/connection/store/connectionSheet.store'
import { aConnection } from '../../support/connectionFixture'

vi.mock('@/features/connection/components/ConnectionSheet.vue', () => ({
  default: { name: 'ConnectionSheet', emits: ['saved', 'close'], template: '<div data-testid="sheet" />' }
}))

async function mountHost() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/connections/:id?', name: 'connections', component: { template: '<div />' } }, { path: '/:p(.*)*', component: { template: '<div />' } }]
  })
  await router.push('/projects')
  return { router, host: mount(ConnectionSheetHost, { global: { plugins: [router] } }) }
}

describe('the connection sheet host', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('draws the sheet only while one is asked for', async () => {
    const { host } = await mountHost()
    expect(host.find('[data-testid="sheet"]').exists()).toBe(false)

    useConnectionSheetStore().create()
    await flushPromises()

    expect(host.find('[data-testid="sheet"]').exists()).toBe(true)
  })

  it('opens what was saved and asks for the credential it still lacks', async () => {
    const { host, router } = await mountHost()
    const sheet = useConnectionSheetStore()
    sheet.create()
    await flushPromises()

    host.getComponent({ name: 'ConnectionSheet' }).vm.$emit('saved', aConnection('hub', { credentialSetAt: null }))
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/connections/hub')
    expect(sheet.credentialWanted).toBe('hub')
  })
})
