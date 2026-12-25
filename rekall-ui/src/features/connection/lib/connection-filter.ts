import { KIND_ORDER } from '@/features/connection/lib/connection-order'
import { CONNECTION_KIND_LABEL, type Connection, type ConnectionKind } from '@/features/connection/model/connection'
import type { CompanyId } from '@/model/branded'

/** The connections of one kind, as a group of the list. */
export interface KindSection {
  readonly kind: ConnectionKind
  readonly connections: readonly Connection[]
}

export function sharedWith(connections: readonly Connection[], companyId: CompanyId | null): readonly Connection[] {
  return companyId === null ? connections : connections.filter((connection) => connection.companyIds.includes(companyId))
}

/** The connections a search finds by their title, their short name or their kind. */
export function connectionsMatching(connections: readonly Connection[], needle: string): Connection[] {
  const sought = needle.trim().toLowerCase()
  return connections.filter((connection) =>
    [connection.title, connection.label, CONNECTION_KIND_LABEL[connection.kind]].some((text) => text.toLowerCase().includes(sought))
  )
}

/** The kinds that have a match, in `KIND_ORDER`, each by label: kinds never interleave. */
export function sectionsByKind(connections: readonly Connection[]): KindSection[] {
  return KIND_ORDER.map((kind) => ({
    kind,
    connections: connections.filter((connection) => connection.kind === kind).sort((a, b) => a.label.localeCompare(b.label))
  })).filter((section) => section.connections.length > 0)
}
