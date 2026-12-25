import { describe, expect, it } from 'vitest'
import { hubSystems, projectSystems } from '@/features/connection/lib/connection-systems'
import { invitationOf, needsOf } from '@/features/connection/lib/connection-needs'
import { wholeScope } from '@/features/connection/lib/connection-fields'
import { firstKindOf } from '@/features/connection/lib/connection-order'
import { connectionTrunks } from '@/features/connection/lib/connection-trunks'
import type { Connection, ConnectionKind, ProjectConnection } from '@/features/connection/model/connection'
import type { ConnectionId, ProjectConnectionId, ProjectId } from '@/model/branded'
import type { SystemTab } from '@/features/connection/lib/connection-systems'
import { ACME, GLOBEX, aKindedConnection } from '../../support/connectionFixture'

const NO_FAILURE: ReadonlySet<ConnectionId> = new Set()

function tabOf(tabs: readonly SystemTab[], kind: ConnectionKind): SystemTab {
  return tabs.find((tab) => tab.kind === kind)!
}

function bindingOf(connection: Connection, target: string): ProjectConnection {
  return {
    id: `b-${connection.id}-${target}` as ProjectConnectionId,
    connectionId: connection.id,
    projectId: 'p-1' as ProjectId,
    kind: connection.kind,
    label: target,
    title: connection.title,
    baseUrl: connection.baseUrl,
    kubeContext: null,
    target,
    taskManager: false,
    credentialSetAt: connection.credentialSetAt
  }
}

describe('the systems of the hub', () => {
  it('names all six in one order, with what the workspace has of each', () => {
    const tabs = hubSystems([aKindedConnection('a', 'GITLAB'), aKindedConnection('b', 'GITLAB'), aKindedConnection('prod', 'KUBERNETES')], NO_FAILURE, null)

    expect(tabs.map((tab) => [tab.kind, tab.line])).toEqual([
      ['KUBERNETES', '1 cluster'],
      ['GITLAB', '2 instances'],
      ['GITHUB', 'None yet'],
      ['JIRA', 'None yet'],
      ['CONFLUENCE', 'None yet'],
      ['GRAFANA', 'None yet']
    ])
    expect(tabs.every((tab) => tab.marks.length === 0)).toBe(true)
  })

  it('counts once a connection that waits for two reasons, and says both', () => {
    const waiting = aKindedConnection('edge', 'KUBERNETES', { credentialSetAt: null, companyIds: [] })
    const unshared = aKindedConnection('lab', 'KUBERNETES', { companyIds: [] })

    expect(tabOf(hubSystems([waiting, unshared], NO_FAILURE, null), 'KUBERNETES').marks).toEqual([
      { tone: 'warn', text: '2 waiting', title: '1 without a kubeconfig, 2 not shared with any company' }
    ])
  })

  it('marks a failed check only on a connection that has a credential', () => {
    const connections = [aKindedConnection('wiki', 'CONFLUENCE'), aKindedConnection('old', 'JIRA', { credentialSetAt: null })]
    const tabs = hubSystems(connections, new Set(['wiki', 'old'] as ConnectionId[]), null)

    expect(tabOf(tabs, 'CONFLUENCE').marks).toEqual([{ tone: 'danger', text: '1 failed' }])
    expect(tabOf(tabs, 'JIRA').marks.map((mark) => mark.text)).toEqual(['1 waiting'])
  })

  it('counts only what the chosen company can use', () => {
    const connections = [aKindedConnection('a', 'GITLAB', { companyIds: [ACME, GLOBEX] }), aKindedConnection('jira', 'JIRA', { companyIds: [ACME] })]
    const tabs = hubSystems(connections, NO_FAILURE, GLOBEX)

    expect(tabOf(tabs, 'GITLAB').line).toBe('1 instance')
    expect(tabOf(tabs, 'JIRA').line).toBe('None shared')
    expect(tabOf(tabs, 'GRAFANA').line).toBe('None yet')
  })
})

describe('the systems of a project', () => {
  const github = aKindedConnection('hub', 'GITHUB')
  const cluster = aKindedConnection('prod', 'KUBERNETES', { credentialSetAt: null })
  const shared = [github, cluster, aKindedConnection('jira', 'JIRA')]

  it('counts what it uses in the words of each system', () => {
    const trunks = connectionTrunks([bindingOf(github, 'acme/a'), bindingOf(github, 'acme/b'), bindingOf(cluster, 'apps')], shared)
    const tabs = projectSystems(trunks, shared, NO_FAILURE)

    expect(tabOf(tabs, 'GITHUB').line).toBe('2 repositories')
    expect(tabOf(tabs, 'KUBERNETES')).toMatchObject({ line: '1 namespace', marks: [{ tone: 'warn', text: 'No kubeconfig' }] })
    expect(tabOf(tabs, 'JIRA').line).toBe('Not used')
    expect(tabOf(tabs, 'GRAFANA').line).toBe('None shared')
  })

  it('says a check failed on a connection it uses', () => {
    const trunks = connectionTrunks([bindingOf(github, 'acme/a')], shared)

    expect(tabOf(projectSystems(trunks, shared, new Set([github.id])), 'GITHUB').marks).toEqual([{ tone: 'danger', text: 'Check failed' }])
  })
})

describe('the words of a system', () => {
  it('opens on the first system that has something', () => {
    expect(firstKindOf([{ kind: 'JIRA' }, { kind: 'GITLAB' }])).toBe('GITLAB')
    expect(firstKindOf([])).toBeNull()
  })

  it('says what a binding with no target reaches', () => {
    expect(wholeScope('GITLAB', 'platform')).toBe('Everything under platform')
    expect(wholeScope('GITLAB', null)).toBe('The whole instance')
    expect(wholeScope('KUBERNETES', null)).toBe('Every namespace')
  })

  it('lists what to have at hand for the first one', () => {
    expect(needsOf('GRAFANA').map((need) => need.term)).toEqual(['Address', 'Sign-in', 'Certificate'])
    expect(needsOf('KUBERNETES').map((need) => need.term)).toEqual(['Kubeconfig', 'Context'])
    expect(invitationOf('GITHUB')).toContain('narrow it to one repository')
  })
})
