import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as api from '@/features/knowledge/api/versions.api'
import KnowledgeHistory from '@/features/knowledge/components/KnowledgeHistory.vue'
import type { PageState } from '@/features/knowledge/model/version'
import { pageVersion, PROJECT } from './knowledge-fixtures'

vi.mock('@/features/knowledge/api/versions.api')

const KEPT = { name: 'Dashboard', address: 'https://grafana.vega.example/d/payments', environment: '', note: '', projectConnectionId: null, sourceTaskId: null }
const ADDED = { ...KEPT, name: 'Alert rules', address: 'https://grafana.vega.example/alerting' }
const NOW: PageState = { subject: 'PAGE', title: 'Alerting', area: 'Operations', body: 'Kept line.\nNew text.', entries: [ADDED] }

let pinia: Pinia
let wrapper: VueWrapper | null = null

async function render(): Promise<VueWrapper> {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<div />' } }] })
  wrapper = mount(KnowledgeHistory, {
    props: { projectId: PROJECT, recordId: 's-1', name: 'Alerting', current: NOW, backTo: '/projects/p-1/knowledge/page/s-1' },
    global: { plugins: [pinia, router] }
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  vi.mocked(api.fetchVersions).mockResolvedValue([
    pageVersion('v-2', { body: 'Kept line.\nOld text.', entries: [KEPT] }),
    pageVersion('v-1', { title: 'Alerting', body: 'First text.', entries: [ADDED] })
  ])
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('the history of a page', () => {
  it('compares the latest version with the text of now and names what a restore changes', async () => {
    const history = await render()

    expect(history.get('[data-testid="version-why"]').text()).toContain('Replaced by an accepted rewrite for')
    expect(history.get('[data-testid="version-why"]').text()).toContain('task:VG-12')
    expect(history.findAll('[data-testid="compared-removed"]').map((line) => line.text())).toEqual(['New text.'])
    expect(history.findAll('[data-testid="compared-added"]').map((line) => line.text())).toEqual(['Old text.'])
    expect(history.get('[data-testid="version-rename"]').text()).toBe('Restoring changes the title from Alerting to Monitoring.')
    expect(history.get('[data-testid="restored-entries"]').text()).toContain('Restoring brings back these entries: Dashboard')
    expect(history.get('[data-testid="restored-entries"]').text()).toContain('Restoring removes these entries: Alert rules')
  })

  it('compares an earlier version when it is picked, leaving matching entries alone', async () => {
    const history = await render()

    await history.get('[data-testid="version-v-1"]').trigger('click')

    expect(history.get('[data-testid="restored-entries"]').text()).toBe('Its Where to find it entries stay as they are.')
    expect(history.find('[data-testid="version-rename"]').exists()).toBe(false)
  })

  it('restores the picked version and says so', async () => {
    const history = await render()

    await history.get('[data-testid="version-v-1"]').trigger('click')
    await history.get('[data-testid="version-restore"]').trigger('click')
    await flushPromises()

    expect(api.restoreVersion).toHaveBeenCalledWith('v-1')
    expect(history.emitted('restored')).toHaveLength(1)
  })

  it('says when nothing was ever replaced', async () => {
    vi.mocked(api.fetchVersions).mockResolvedValue([])
    const history = await render()

    expect(history.get('[data-testid="history-empty"]').text()).toContain('No earlier version of Alerting')
  })
})
