import { KIND_ORDER } from '@/features/connection/lib/connection-order'
import type { ConnectionKind } from '@/features/connection/model/connection'
import { asCompanyId, type CompanyId } from '@/model/branded'

export interface HubView {
  readonly companyId: CompanyId | null
  readonly kind: ConnectionKind | null
}

export type RouteQuery = Readonly<Record<string, string | readonly (string | null)[] | null | undefined>>

function single(value: RouteQuery[string]): string | null {
  const first = Array.isArray(value) ? value[0] : value
  return typeof first === 'string' && first !== '' ? first : null
}

/** A `returnTo` is followed only when it stays inside the app. */
export function internalPath(value: string | null): string | null {
  return value !== null && value.startsWith('/') && !value.startsWith('//') ? value : null
}

export function viewFromQuery(query: RouteQuery): HubView {
  const company = single(query.company)
  const kind = single(query.kind)
  return {
    companyId: company ? asCompanyId(company) : null,
    kind: KIND_ORDER.find((known) => known === kind) ?? null
  }
}

export function returnToFromQuery(query: RouteQuery): string | null {
  return internalPath(single(query.returnTo))
}

/** The query that keeps a view and a way back; what is not set leaves no key. */
export function queryOf(view: HubView, returnTo: string | null): Record<string, string> {
  const entries: [string, string | null][] = [
    ['company', view.companyId],
    ['kind', view.kind],
    ['returnTo', returnTo]
  ]
  return Object.fromEntries(entries.filter((entry): entry is [string, string] => entry[1] !== null))
}

/** What the way back is called: the project it came from by name, or the screen. */
export function returnLabelOf(path: string, projectTitles: ReadonlyMap<string, string>): string {
  const project = /^\/projects\/([^/?#]+)/.exec(path)
  if (project) return projectTitles.get(project[1]!) ?? 'Project'
  if (path.startsWith('/projects')) return 'Projects'
  if (path.startsWith('/companies')) return 'Companies'
  return 'where you were'
}
