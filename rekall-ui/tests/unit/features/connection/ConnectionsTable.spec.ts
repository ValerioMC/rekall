import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import ConnectionsTable from '@/features/connection/components/ConnectionsTable.vue'
import type { ConnectionCompanyMark } from '@/features/connection/model/connection'
import { ACME, GLOBEX, aKindedConnection } from '../../support/connectionFixture'

const COMPANIES: ConnectionCompanyMark[] = [
  { id: ACME, name: 'Acme', logoImageVersion: null },
  { id: GLOBEX, name: 'Globex', logoImageVersion: null }
]

const CONNECTIONS = [
  aKindedConnection('prod', 'KUBERNETES', { baseUrl: null, kubeContext: 'prod', companyIds: [GLOBEX], credentialSetAt: null }),
  aKindedConnection('platform', 'GITLAB', { rootPath: 'platform', companyIds: [ACME, GLOBEX], projectCount: 1 }),
  aKindedConnection('orphan', 'JIRA', { companyIds: [] })
]

async function render() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/connections/:id?', name: 'connections', component: { template: '<div />' } }]
  })
  await router.push('/connections')
  return mount(ConnectionsTable, { props: { connections: CONNECTIONS, companies: COMPANIES }, global: { plugins: [createPinia(), router] } })
}

beforeEach(() => setActivePinia(createPinia()))

describe('the Connections table', () => {
  it('draws one band per kind with its count and what in it waits on a person', async () => {
    const table = await render()

    expect(table.findAll('[data-testid="connection-band-header"]').map((header) => header.attributes('data-kind'))).toEqual([
      'KUBERNETES',
      'GITLAB',
      'JIRA'
    ])
    expect(table.get('[data-testid="connection-band-KUBERNETES"] [data-testid="connection-band-missing"]').text()).toBe('1 without credential')
    expect(table.get('[data-testid="connection-band-JIRA"] [data-testid="connection-band-unshared"]').text()).toBe('1 not shared')
    expect(table.find('[data-testid="connection-band-GITLAB"] [data-testid="connection-band-missing"]').exists()).toBe(false)
  })

  it('names the companies a connection is shared with, and flags one shared with none', async () => {
    const table = await render()

    expect(table.get('[data-testid="connection-band-GITLAB"] [data-testid="connection-companies"]').text()).toBe('Acme, Globex')
    expect(table.get('[data-testid="connection-band-JIRA"] [data-testid="connection-unshared"]').text()).toBe('Not shared')
  })

  it('keeps the sharing under the name for a pane too narrow for its column', async () => {
    const table = await render()

    const captions = table.findAll('[data-testid="connection-sharing-caption"]').map((caption) => caption.text())

    expect(captions).toEqual(['Globex', 'Acme, Globex', 'Not shared with any company'])
  })

  it('labels each row link with the kind, the credential and the companies', async () => {
    const table = await render()

    const labels = table.findAll('[data-testid="connection-link"]').map((link) => link.attributes('aria-label'))

    expect(labels).toEqual([
      'Open The prod, Kubernetes, no credential, shared with Globex',
      'Open The platform, GitLab, credential stored, shared with Acme, Globex',
      'Open The orphan, Jira, credential stored, not shared with any company'
    ])
  })

  it('folds a band from its toggle and opens it again', async () => {
    const table = await render()
    const toggle = table.get('[data-testid="connection-band-GITLAB"] [data-testid="connection-band-toggle"]')

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(table.findAll('[data-testid="connection-row"]')).toHaveLength(2)

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(table.findAll('[data-testid="connection-row"]')).toHaveLength(3)
  })

  it('exposes the table to assistive technology with named columns', async () => {
    const table = await render()

    expect(table.get('[role="table"]').attributes('aria-label')).toBe('Connections')
    expect(table.findAll('[role="columnheader"]').map((header) => header.text())).toEqual(['Name', 'Address', 'Credential', 'Shared with', 'Projects'])
  })
})
