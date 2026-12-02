import { sectionsByKind } from '@/features/connection/lib/connection-filter'
import type { Connection, ConnectionKind } from '@/features/connection/model/connection'
import type { ConnectionId } from '@/model/branded'

/** One kind's connections as a band of the Connections table, with the counts of what waits on a person. */
export interface ConnectionBand {
  readonly kind: ConnectionKind
  readonly connections: readonly Connection[]
  readonly missingCredential: number
  readonly checkFailed: number
  readonly unshared: number
}

/** A failed check only counts on a connection that has a credential: without one, "missing" is what the row says. */
function buildBand(kind: ConnectionKind, connections: readonly Connection[], failed: ReadonlySet<ConnectionId>): ConnectionBand {
  return {
    kind,
    connections,
    missingCredential: connections.filter((connection) => connection.credentialSetAt === null).length,
    checkFailed: connections.filter((connection) => connection.credentialSetAt !== null && failed.has(connection.id)).length,
    unshared: connections.filter((connection) => connection.companyIds.length === 0).length
  }
}

/** The connections by kind in `KIND_ORDER`, each band by label, kinds with no match left out. */
export function bandsByKind(connections: readonly Connection[], failed: ReadonlySet<ConnectionId>): ConnectionBand[] {
  return sectionsByKind(connections).map((section) => buildBand(section.kind, section.connections, failed))
}
