import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import * as api from '@/features/connection/api/connections.api'
import ConnectionSheet from '@/features/connection/components/ConnectionSheet.vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Connection, ConnectionKind } from '@/features/connection/model/connection'
import { useConsoleStore } from '@/stores/console.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { CompanyId, ProjectId } from '@/model/branded'
import { ACME, GLOBEX, aConnection } from '../../support/connectionFixture'

vi.mock('@/features/connection/api/connections.api')

const COMPANIES = [
  { id: ACME, name: 'Acme' },
  { id: GLOBEX, name: 'Globex' }
]

function mountSheet(connection: Connection | null, initialKind: ConnectionKind | null = null, initialCompanyIds: CompanyId[] = []) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<div />' } }] })
  return mount(ConnectionSheet, {
    props: { connection, initialKind, initialCompanyIds, companies: COMPANIES },
    global: { plugins: [router] },
    attachTo: document.body
  })
}

describe('ConnectionSheet', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('asks for a root path on GitLab and GitHub only, with a worked example', async () => {
    const wrapper = mountSheet(null, 'GITLAB')

    expect(wrapper.find('[data-testid="connection-root-path"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Leave empty to cover the whole instance')
    await wrapper.get('[data-testid="kind-GITHUB"]').setValue(true)
    expect(wrapper.text()).toContain('Account or organisation')
    await wrapper.get('[data-testid="kind-KUBERNETES"]').setValue(true)
    expect(wrapper.find('[data-testid="connection-root-path"]').exists()).toBe(false)
    await wrapper.get('[data-testid="kind-JIRA"]').setValue(true)
    expect(wrapper.find('[data-testid="connection-root-path"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('names the system in its heading and its key, and starts GitHub on its usual address', async () => {
    const wrapper = mountSheet(null, 'GITLAB')
    const address = () => (wrapper.get('[data-testid="connection-url"]').element as HTMLInputElement).value

    expect(wrapper.get('[data-testid="sheet-heading"]').text()).toBe('New GitLab instance')
    expect(wrapper.get('[data-testid="save-connection"]').text()).toBe('Create GitLab instance')
    expect(address()).toBe('')

    await wrapper.get('[data-testid="kind-GITHUB"]').setValue(true)
    expect(address()).toBe('https://github.com')
    await wrapper.get('[data-testid="kind-GRAFANA"]').setValue(true)
    expect(address()).toBe('')
    await wrapper.get('[data-testid="connection-url"]').setValue('https://ops.example.com')
    await wrapper.get('[data-testid="kind-GITLAB"]').setValue(true)
    expect(address()).toBe('https://ops.example.com')
    wrapper.unmount()
  })

  it('lists the kinds in the order every list uses', () => {
    const wrapper = mountSheet(null)

    expect(wrapper.findAll('input[name="connection-kind"]').map((input) => input.attributes('data-testid'))).toEqual([
      'kind-KUBERNETES',
      'kind-GITLAB',
      'kind-GITHUB',
      'kind-JIRA',
      'kind-CONFLUENCE',
      'kind-GRAFANA'
    ])
    wrapper.unmount()
  })

  it('creates a GitLab connection with its root path and the companies picked, starting from the company in view', async () => {
    vi.mocked(api.createConnection).mockResolvedValue(aConnection('platform', { rootPath: 'platform/backend' }))
    const wrapper = mountSheet(null, 'GITLAB', [ACME])
    await wrapper.get('[data-testid="connection-title"]').setValue('Platform')
    await wrapper.get('[data-testid="connection-url"]').setValue('https://gitlab.example.com')
    await wrapper.get('[data-testid="connection-root-path"]').setValue(' platform/backend ')
    const boxes = wrapper.findAll('[data-testid="company-picker"] input[type="checkbox"]')
    expect((boxes[0]?.element as HTMLInputElement).checked).toBe(true)
    await boxes[1]?.setValue(true)
    await wrapper.get('[data-testid="save-connection"]').trigger('click')
    await flushPromises()

    expect(api.createConnection).toHaveBeenCalledWith({
      kind: 'GITLAB',
      title: 'Platform',
      label: 'platform',
      baseUrl: 'https://gitlab.example.com',
      rootPath: 'platform/backend',
      companyIds: [ACME, GLOBEX]
    })
    expect(wrapper.emitted('saved')).toHaveLength(1)
    wrapper.unmount()
  })

  it('binds the projects ticked of the companies picked once the connection is created', async () => {
    useConsoleStore().projects = [
      { id: 'p-billing' as ProjectId, title: 'Billing', companyId: ACME, status: 'ACTIVE' },
      { id: 'p-old' as ProjectId, title: 'Old', companyId: ACME, status: 'ARCHIVED' },
      { id: 'p-site' as ProjectId, title: 'Site', companyId: GLOBEX, status: 'ACTIVE' }
    ] as unknown as Project[]
    vi.mocked(api.createConnection).mockResolvedValue(aConnection('platform'))
    vi.mocked(api.bindConnection).mockResolvedValue({} as never)
    vi.mocked(api.fetchConnections).mockResolvedValue([])
    const wrapper = mountSheet(null, 'GITLAB', [ACME])

    const options = wrapper.findAll('[data-testid="project-option"]')
    expect(options.map((option) => option.text())).toEqual(['Billing'])
    await options[0]?.get('input').setValue(true)
    await wrapper.get('[data-testid="connection-title"]').setValue('Platform')
    await wrapper.get('[data-testid="connection-url"]').setValue('https://gitlab.example.com')
    await wrapper.get('[data-testid="save-connection"]').trigger('click')
    await flushPromises()

    expect(api.bindConnection).toHaveBeenCalledTimes(1)
    expect(api.bindConnection).toHaveBeenCalledWith('p-billing', 'platform', { target: null })
    wrapper.unmount()
  })

  it('asks for a proxy only on a Jira or Grafana connection', () => {
    const gitlab = mountSheet(null, 'GITLAB')
    const jira = mountSheet(null, 'JIRA')
    const grafana = mountSheet(null, 'GRAFANA')

    expect(gitlab.find('[data-testid="connection-proxy"]').exists()).toBe(false)
    expect(jira.find('[data-testid="connection-proxy"]').exists()).toBe(true)
    expect(grafana.find('[data-testid="connection-proxy"]').exists()).toBe(true)
    gitlab.unmount()
    jira.unmount()
    grafana.unmount()
  })

  it('creates a Jira connection with the proxy typed', async () => {
    vi.mocked(api.createConnection).mockResolvedValue(aConnection('jira', { kind: 'JIRA' }))
    const wrapper = mountSheet(null, 'JIRA', [ACME])

    await wrapper.get('[data-testid="connection-title"]').setValue('Acme Jira')
    await wrapper.get('[data-testid="connection-url"]').setValue('https://example.atlassian.net')
    await wrapper.get('[data-testid="connection-proxy"]').setValue(' http://proxy.example.com:8080 ')
    await wrapper.get('[data-testid="save-connection"]').trigger('click')
    await flushPromises()

    expect(api.createConnection).toHaveBeenCalledWith({
      companyIds: [ACME],
      kind: 'JIRA',
      title: 'Acme Jira',
      label: 'acme-jira',
      baseUrl: 'https://example.atlassian.net',
      proxyUrl: 'http://proxy.example.com:8080'
    })
    wrapper.unmount()
  })

  it('asks whether to accept a self-signed certificate only on a Grafana connection', () => {
    const jira = mountSheet(null, 'JIRA')
    const grafana = mountSheet(null, 'GRAFANA')

    expect(jira.find('[data-testid="connection-accept-self-signed"]').exists()).toBe(false)
    expect(grafana.find('[data-testid="connection-accept-self-signed"]').exists()).toBe(true)
    jira.unmount()
    grafana.unmount()
  })

  it('creates a Grafana connection that accepts a self-signed certificate', async () => {
    vi.mocked(api.createConnection).mockResolvedValue(aConnection('grafana', { kind: 'GRAFANA', acceptSelfSigned: true }))
    const wrapper = mountSheet(null, 'GRAFANA', [ACME])

    await wrapper.get('[data-testid="connection-title"]').setValue('Grafana')
    await wrapper.get('[data-testid="connection-url"]').setValue('https://10.36.97.212/grafana')
    await wrapper.get('[data-testid="connection-accept-self-signed"] input').setValue(true)
    await wrapper.get('[data-testid="save-connection"]').trigger('click')
    await flushPromises()

    expect(api.createConnection).toHaveBeenCalledWith(expect.objectContaining({ kind: 'GRAFANA', acceptSelfSigned: true }))
    wrapper.unmount()
  })

  it('turns the self-signed certificate off again on an edit', async () => {
    const grafana = aConnection('grafana', { kind: 'GRAFANA', acceptSelfSigned: true })
    vi.mocked(api.updateConnection).mockResolvedValue({ ...grafana, acceptSelfSigned: false })
    const wrapper = mountSheet(grafana)

    expect((wrapper.get('[data-testid="connection-accept-self-signed"] input').element as HTMLInputElement).checked).toBe(true)
    await wrapper.get('[data-testid="connection-accept-self-signed"] input').setValue(false)
    await wrapper.get('[data-testid="save-connection"]').trigger('click')
    await flushPromises()

    expect(api.updateConnection).toHaveBeenCalledWith('grafana', expect.objectContaining({ acceptSelfSigned: false }))
    wrapper.unmount()
  })

  it('clears the proxy of an edited connection when it is emptied', async () => {
    const jira = aConnection('jira', { kind: 'JIRA', proxyUrl: 'http://proxy.example.com:8080' })
    vi.mocked(api.updateConnection).mockResolvedValue({ ...jira, proxyUrl: null })
    const wrapper = mountSheet(jira)

    expect((wrapper.get('[data-testid="connection-proxy"]').element as HTMLInputElement).value).toBe('http://proxy.example.com:8080')
    await wrapper.get('[data-testid="connection-proxy"]').setValue('')
    await wrapper.get('[data-testid="save-connection"]').trigger('click')
    await flushPromises()

    expect(api.updateConnection).toHaveBeenCalledWith('jira', expect.objectContaining({ proxyUrl: '' }))
    wrapper.unmount()
  })

  it('edits without the company checklist, pointing to where companies are changed instead', async () => {
    const wrapper = mountSheet(aConnection('platform', { rootPath: 'platform' }))

    expect(wrapper.find('[data-testid="company-picker"]').exists()).toBe(false)
    expect(wrapper.find('input[name="connection-kind"]').exists()).toBe(false)
    await wrapper.get('[data-testid="sheet-edit-companies"]').trigger('click')
    expect(wrapper.emitted('editCompanies')).toHaveLength(1)
    wrapper.unmount()
  })

  it('clears the root path of an edited connection when it is emptied', async () => {
    vi.mocked(api.updateConnection).mockResolvedValue(aConnection('platform'))
    const wrapper = mountSheet(aConnection('platform', { rootPath: 'platform' }))

    await wrapper.get('[data-testid="connection-root-path"]').setValue('')
    await wrapper.get('[data-testid="save-connection"]').trigger('click')
    await flushPromises()

    expect(api.updateConnection).toHaveBeenCalledWith('platform', expect.objectContaining({ rootPath: '' }))
    wrapper.unmount()
  })

  it('refuses a missing title in a summary that takes focus, and a label another connection holds', async () => {
    vi.mocked(api.fetchConnections).mockResolvedValue([aConnection('taken', { title: 'Taken one' })])
    const wrapper = mountSheet(null, 'GITLAB')
    const { useConnectionsStore } = await import('@/features/connection/store/connections.store')
    await useConnectionsStore().load()

    await wrapper.get('[data-testid="connection-url"]').setValue('https://gitlab.example.com')
    await wrapper.get('[data-testid="save-connection"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="error-summary"]').text()).toContain('A title is required.')
    expect(document.activeElement).toBe(wrapper.get('[data-testid="error-summary"]').element)

    await wrapper.get('[data-testid="connection-title"]').setValue('Taken')
    await wrapper.get('[data-testid="save-connection"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="error-summary"]').text()).toContain('The short name taken is already used by Taken one.')
    expect(api.createConnection).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
