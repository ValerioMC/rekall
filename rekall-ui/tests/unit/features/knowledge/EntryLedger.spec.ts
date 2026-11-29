import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import * as api from '@/features/knowledge/api/entries.api'
import EntryLedger from '@/features/knowledge/components/EntryLedger.vue'
import { useKnowledgeEntriesStore } from '@/features/knowledge/store/entries.store'
import { asTaskId } from '@/model/branded'
import { entry, page, PROJECT } from './knowledge-fixtures'

vi.mock('@/features/knowledge/api/entries.api')

const PAGES = [page('s-1', 'Monitoring'), page('s-2', 'Deployment', 1)]
const ENTRIES = [
  entry('Payments dashboard', { address: 'https://grafana.vega.example/d/payments', environment: 'production', connectionLabel: 'Grafana', sourceTaskId: asTaskId('t-1'), sourceTaskCode: 'VG-12' }),
  entry('Roll back', { sectionId: PAGES[1]!.id, address: 'kubectl rollout undo deploy/api', note: 'Previous image' })
]
const CREDENTIAL = 'This address holds a credential, which an entry never keeps. Remove it, and keep the credential in Connections.'

let pinia: Pinia
let wrapper: VueWrapper | null = null

async function render(sections = PAGES): Promise<VueWrapper> {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<div />' } }] })
  await useKnowledgeEntriesStore().load(PROJECT)
  wrapper = mount(
    {
      components: { EntryLedger },
      setup: () => ({ store: useKnowledgeEntriesStore(), project: PROJECT, sections }),
      template: '<EntryLedger :project-id="project" :entries="store.entriesOf(project)" :sections="sections" :connections="[]" />'
    },
    { global: { plugins: [pinia, router] }, attachTo: document.body }
  )
  await flushPromises()
  return wrapper
}

const rows = (list: VueWrapper): string[] => list.findAll('[data-testid^="entry-row-"]').map((row) => row.text())

async function fill(list: VueWrapper, name: string, address: string): Promise<void> {
  await list.get('[data-testid="entry-name"]').setValue(name)
  await list.get('[data-testid="entry-address-field"]').setValue(address)
  await list.get('[data-testid="entry-form"]').trigger('submit')
  await flushPromises()
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  vi.mocked(api.fetchEntries).mockResolvedValue(ENTRIES)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('the project-wide Where to find it list', () => {
  it('lists every entry with its page, connection and source task', async () => {
    const list = await render()

    expect(rows(list)).toHaveLength(2)
    expect(rows(list)[0]).toContain('Monitoring')
    expect(rows(list)[0]).toContain('via Grafana')
    expect(rows(list)[0]).toContain('task:VG-12')
    expect(rows(list)[1]).toContain('you')
  })

  it('opens a web address in the browser and copies a command', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const list = await render()

    expect(list.get('[data-testid="entry-open"]').attributes('href')).toBe(ENTRIES[0]!.address)
    await list.get('[data-testid="entry-copy"]').trigger('click')
    await flushPromises()

    expect(writeText).toHaveBeenCalledWith('kubectl rollout undo deploy/api')
  })

  it.each([
    ['name', 'payments'],
    ['address', 'rollout'],
    ['note', 'previous image'],
    ['environment', 'PRODUCTION'],
    ['page title', 'deployment']
  ])('filters by %s', async (_field, query) => {
    const list = await render()

    await list.get('[data-testid="entry-filter"]').setValue(query)

    expect(rows(list)).toHaveLength(1)
  })

  it('says when nothing matches', async () => {
    const list = await render()

    await list.get('[data-testid="entry-filter"]').setValue('kibana')

    expect(list.get('[data-testid="ledger-no-match"]').text()).toContain('Nothing matches kibana')
  })

  it('adds an entry on the first page', async () => {
    const list = await render()

    await list.get('[data-testid="ledger-add"]').trigger('click')
    await fill(list, 'Alerts', 'https://grafana.vega.example/alerting')

    expect(api.createEntry).toHaveBeenCalledWith(PROJECT, {
      sectionId: 's-1',
      name: 'Alerts',
      address: 'https://grafana.vega.example/alerting',
      environment: '',
      note: '',
      projectConnectionId: ''
    })
    expect(list.find('[data-testid="entry-form"]').exists()).toBe(false)
  })

  it('asks for a name and an address before sending anything', async () => {
    const list = await render()

    await list.get('[data-testid="ledger-add"]').trigger('click')
    await fill(list, '  ', '')

    expect(list.get('[data-testid="entry-name-error"]').text()).toBe('Name the entry.')
    expect(list.get('[data-testid="entry-address-error"]').text()).toBe('Give a URL, a command or a path.')
    expect(api.createEntry).not.toHaveBeenCalled()
  })

  it('shows the refusal of an address with a credential under the address, keeping the form', async () => {
    vi.mocked(api.createEntry).mockRejectedValue(new ApiError(400, CREDENTIAL, ''))
    const list = await render()

    await list.get('[data-testid="ledger-add"]').trigger('click')
    await fill(list, 'Broker', 'amqp://admin:secret@broker')

    expect(list.get('[data-testid="entry-address-error"]').text()).toBe(CREDENTIAL)
    expect((list.get('[data-testid="entry-name"]').element as HTMLInputElement).value).toBe('Broker')
  })

  it('shows a name clash under the name', async () => {
    vi.mocked(api.createEntry).mockRejectedValue(new ApiError(409, "This project already has an entry named 'Broker'.", ''))
    const list = await render()

    await list.get('[data-testid="ledger-add"]').trigger('click')
    await fill(list, 'Broker', 'localhost:5672')

    expect(list.get('[data-testid="entry-name-error"]').text()).toContain('already has an entry')
  })

  it('moves an entry to another page through its edit form', async () => {
    const list = await render()

    await list.findAll('[data-testid="entry-edit"]')[0]!.trigger('click')
    await list.get('[data-testid="entry-page"] select').setValue('s-2')
    await list.get('[data-testid="entry-form"]').trigger('submit')
    await flushPromises()

    expect(api.updateEntry).toHaveBeenCalledWith('Payments dashboard', expect.objectContaining({ sectionId: 's-2', environment: 'production' }))
  })

  it('asks in place before deleting an entry', async () => {
    const list = await render()

    await list.findAll('[data-testid="entry-delete"]')[0]!.trigger('click')
    expect(list.get('[data-testid="confirm-bar"]').text()).toContain('Delete Payments dashboard from Monitoring?')
    expect(api.deleteEntry).not.toHaveBeenCalled()
    await list.get('[data-testid="confirm-delete"]').trigger('click')
    await flushPromises()

    expect(api.deleteEntry).toHaveBeenCalledWith('Payments dashboard')
  })

  it('offers no new entry while the project has no page', async () => {
    vi.mocked(api.fetchEntries).mockResolvedValue([])
    const list = await render([])

    expect(list.get('[data-testid="ledger-add"]').attributes('disabled')).toBeDefined()
    expect(list.find('[data-testid="ledger-empty"]').exists()).toBe(true)
  })
})
