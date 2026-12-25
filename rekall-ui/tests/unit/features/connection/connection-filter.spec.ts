import { describe, expect, it } from 'vitest'
import { sectionsByKind, sharedWith } from '@/features/connection/lib/connection-filter'
import { viewFromQuery, internalPath, queryOf, returnLabelOf } from '@/features/connection/lib/connection-route'
import { usesByProject } from '@/features/connection/lib/connection-impact'
import { splitTarget } from '@/features/connection/lib/target-scope'
import { changeAnnouncement } from '@/features/connection/lib/connection-changes'
import { ACME, GLOBEX, aBinding, aConnection, aKindedConnection } from '../../support/connectionFixture'

const ALL = [
  aKindedConnection('jira', 'JIRA'),
  aKindedConnection('hub', 'GITHUB', { companyIds: [ACME, GLOBEX] }),
  aKindedConnection('zeta', 'GITLAB', { credentialSetAt: null }),
  aKindedConnection('alpha', 'GITLAB', { companyIds: [] }),
  aKindedConnection('prod', 'KUBERNETES', { companyIds: [GLOBEX] })
]

describe('grouping the connections', () => {
  it('orders the kinds Kubernetes, GitLab, GitHub, Jira and never interleaves them', () => {
    const sections = sectionsByKind(ALL)

    expect(sections.map((section) => section.kind)).toEqual(['KUBERNETES', 'GITLAB', 'GITHUB', 'JIRA'])
    expect(sections[1]?.connections.map((connection) => connection.label)).toEqual(['alpha', 'zeta'])
  })

  it('leaves out the kinds that have no match', () => {
    expect(sectionsByKind(ALL.filter((connection) => connection.kind === 'JIRA')).map((s) => s.kind)).toEqual(['JIRA'])
  })
})

describe('narrowing the connections', () => {
  it('keeps the connections shared with the company, or all of them without one', () => {
    expect(sharedWith(ALL, GLOBEX).map((connection) => connection.label)).toEqual(['hub', 'prod'])
    expect(sharedWith(ALL, null)).toHaveLength(ALL.length)
  })
})

describe('the uses of a connection', () => {
  it('gathers the bindings of a project under it, in first-seen order', () => {
    const uses = usesByProject([aBinding('vega', ACME, { bindingLabel: 'a' }), aBinding('orion', ACME), aBinding('vega', ACME, { bindingLabel: 'b' })])

    expect(uses.map((use) => [use.project.projectId, use.bindings.map((binding) => binding.bindingLabel)])).toEqual([
      ['vega', ['a', 'b']],
      ['orion', ['orion']]
    ])
  })

  it('cuts a target at its last slash', () => {
    expect(splitTarget('platform/orion/web')).toEqual({ parent: 'platform/orion/', leaf: 'web' })
    expect(splitTarget('apps')).toEqual({ parent: '', leaf: 'apps' })
  })
})

describe('the hub in the URL', () => {
  it('reads the company and the open system and drops values it does not know', () => {
    expect(viewFromQuery({ company: ACME, kind: 'GITLAB', status: 'unshared' })).toEqual({ companyId: ACME, kind: 'GITLAB' })
    expect(viewFromQuery({ kind: 'SVN' })).toEqual({ companyId: null, kind: null })
  })

  it('writes only what is set, keeping the way back', () => {
    expect(queryOf({ companyId: ACME, kind: null }, '/projects/p-1')).toEqual({ company: ACME, returnTo: '/projects/p-1' })
    expect(queryOf({ companyId: null, kind: null }, null)).toEqual({})
  })

  it('follows a way back only inside the app', () => {
    expect(internalPath('/projects/p-1')).toBe('/projects/p-1')
    expect(internalPath('https://evil.example.com')).toBeNull()
    expect(internalPath('//evil.example.com')).toBeNull()
    expect(internalPath(null)).toBeNull()
  })

  it('names the way back by the project it came from', () => {
    const titles = new Map([['p-1', 'Billing']])

    expect(returnLabelOf('/projects/p-1', titles)).toBe('Billing')
    expect(returnLabelOf('/companies', titles)).toBe('Companies')
  })
})

describe('announcing a change', () => {
  it('names the connection that changed', () => {
    const before = [aConnection('a'), aConnection('b')]
    const after = [aConnection('a'), aConnection('b', { updatedAt: '2026-10-22T10:00:00Z' })]

    expect(changeAnnouncement(before, after)).toBe('Connection The b updated')
  })

  it('says a connection went when one is missing', () => {
    expect(changeAnnouncement([aConnection('a'), aConnection('b')], [aConnection('a')])).toBe('A connection was removed')
  })
})
