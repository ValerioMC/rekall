import { SYSTEM_UNIT, TARGET_WORDS } from '@/features/connection/lib/connection-fields'
import { sharedWith } from '@/features/connection/lib/connection-filter'
import { plural } from '@/features/connection/lib/connection-impact'
import { KIND_ORDER } from '@/features/connection/lib/connection-order'
import { credentialNoun } from '@/features/connection/lib/credential-draft'
import type { ConnectionTrunk } from '@/features/connection/lib/connection-trunks'
import type { Connection, ConnectionKind } from '@/features/connection/model/connection'
import type { CompanyId, ConnectionId } from '@/model/branded'

export interface SystemMark {
  readonly tone: 'warn' | 'danger'
  readonly text: string
  readonly title?: string
}

export interface SystemTab {
  readonly kind: ConnectionKind
  readonly line: string
  readonly marks: readonly SystemMark[]
}

type FailedChecks = ReadonlySet<ConnectionId>

function hasFailed(credentialSetAt: string | null, id: ConnectionId, failed: FailedChecks): boolean {
  return credentialSetAt !== null && failed.has(id)
}

function waitingMark(kind: ConnectionKind, connections: readonly Connection[]): SystemMark | null {
  const missing = connections.filter((connection) => connection.credentialSetAt === null).length
  const unshared = connections.filter((connection) => connection.companyIds.length === 0).length
  const waiting = connections.filter((connection) => connection.credentialSetAt === null || connection.companyIds.length === 0).length
  if (!waiting) return null
  const reasons = [
    missing ? `${missing} without a ${credentialNoun(kind)}` : null,
    unshared ? `${unshared} not shared with any company` : null
  ]
  return { tone: 'warn', text: `${waiting} waiting`, title: reasons.filter((reason) => reason !== null).join(', ') }
}

function hubMarks(kind: ConnectionKind, connections: readonly Connection[], failed: FailedChecks): SystemMark[] {
  const broken = connections.filter((connection) => hasFailed(connection.credentialSetAt, connection.id, failed)).length
  const waiting = waitingMark(kind, connections)
  return [...(broken ? [{ tone: 'danger' as const, text: `${broken} failed` }] : []), ...(waiting ? [waiting] : [])]
}

function hubLine(kind: ConnectionKind, total: number, shown: number): string {
  if (!total) return 'None yet'
  return shown ? plural(shown, SYSTEM_UNIT[kind]) : 'None shared'
}

export function hubSystems(connections: readonly Connection[], failed: FailedChecks, companyId: CompanyId | null): SystemTab[] {
  return KIND_ORDER.map((kind) => {
    const all = connections.filter((connection) => connection.kind === kind)
    const shown = sharedWith(all, companyId)
    return { kind, line: hubLine(kind, all.length, shown.length), marks: hubMarks(kind, shown, failed) }
  })
}

function projectMarks(kind: ConnectionKind, trunks: readonly ConnectionTrunk[], failed: FailedChecks): SystemMark[] {
  if (trunks.some((trunk) => hasFailed(trunk.credentialSetAt, trunk.connectionId, failed))) return [{ tone: 'danger', text: 'Check failed' }]
  if (trunks.some((trunk) => trunk.credentialSetAt === null)) return [{ tone: 'warn', text: `No ${credentialNoun(kind)}` }]
  return []
}

export function projectSystems(trunks: readonly ConnectionTrunk[], shared: readonly Connection[], failed: FailedChecks): SystemTab[] {
  return KIND_ORDER.map((kind) => {
    const used = trunks.filter((trunk) => trunk.kind === kind)
    const bindings = used.reduce((count, trunk) => count + trunk.bindings.length, 0)
    const words = TARGET_WORDS[kind]
    const unused = shared.some((connection) => connection.kind === kind) ? 'Not used' : 'None shared'
    return { kind, line: bindings ? plural(bindings, words.unit, words.units) : unused, marks: projectMarks(kind, used, failed) }
  })
}
