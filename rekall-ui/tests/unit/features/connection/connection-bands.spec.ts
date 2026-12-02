import { describe, expect, it } from 'vitest'
import { bandsByKind } from '@/features/connection/lib/connection-bands'
import type { ConnectionId } from '@/model/branded'
import { ACME, aKindedConnection } from '../../support/connectionFixture'

const NO_FAILURE: ReadonlySet<ConnectionId> = new Set()

describe('connection bands', () => {
  it('puts each kind in its own band in the shared kind order, each by label', () => {
    const bands = bandsByKind(
      [aKindedConnection('jira', 'JIRA'), aKindedConnection('b-lab', 'GITLAB'), aKindedConnection('prod', 'KUBERNETES'), aKindedConnection('a-lab', 'GITLAB')],
      NO_FAILURE
    )

    expect(bands.map((band) => [band.kind, band.connections.map((connection) => connection.label)])).toEqual([
      ['KUBERNETES', ['prod']],
      ['GITLAB', ['a-lab', 'b-lab']],
      ['JIRA', ['jira']]
    ])
  })

  it('counts what waits on a person: no credential, a failed check, no company', () => {
    const [band] = bandsByKind(
      [
        aKindedConnection('stored', 'GITLAB'),
        aKindedConnection('empty', 'GITLAB', { credentialSetAt: null }),
        aKindedConnection('broken', 'GITLAB'),
        aKindedConnection('alone', 'GITLAB', { companyIds: [] })
      ],
      new Set(['broken' as ConnectionId])
    )

    expect(band).toMatchObject({ missingCredential: 1, checkFailed: 1, unshared: 1 })
  })

  it('does not count a failed check on a connection that has no credential', () => {
    const [band] = bandsByKind([aKindedConnection('empty', 'GITLAB', { credentialSetAt: null, companyIds: [ACME] })], new Set(['empty' as ConnectionId]))

    expect(band).toMatchObject({ missingCredential: 1, checkFailed: 0 })
  })

  it('leaves out a kind with no connection', () => {
    expect(bandsByKind([], NO_FAILURE)).toEqual([])
  })
})
