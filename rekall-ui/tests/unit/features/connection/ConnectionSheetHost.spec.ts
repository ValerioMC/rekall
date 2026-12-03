import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import ConnectionSheetHost from '@/features/connection/components/ConnectionSheetHost.vue'
import { useConnectionSheetStore } from '@/features/connection/store/connectionSheet.store'
import { aConnection } from '../../support/connectionFixture'

vi.mock('@/features/connection/components/ConnectionSheet.vue', () => ({
  default: { name: 'ConnectionSheet', emits: ['saved', 'close'], template: '<div data-testid="sheet" />' }
}))

const mounted: Array<{ unmount: () => void }> = []

async function mountHost() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/connections/:id?', name: 'connections', component: { template: '<div />' } }, { path: '/:p(.*)*', component: { template: '<div />' } }]
  })
  await router.push('/projects')
  const host = mount(ConnectionSheetHost, { global: { plugins: [router] } })
  mounted.push(host)
  return { router, host }
}

describe('the connection sheet host', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => mounted.splice(0).forEach((host) => host.unmount()))

  it('teleports the sheet to the body while one is asked for', async () => {
    const sheet = useConnectionSheetStore()
    await mountHost()
    expect(document.querySelector('[data-testid="sheet"]')).toBeNull()

    sheet.create()
    await flushPromises()

    expect(document.body.querySelector('[data-testid="sheet"]')).not.toBeNull()

    sheet.close()
    await flushPromises()

    expect(document.querySelector('[data-testid="sheet"]')).toBeNull()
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
