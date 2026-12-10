import type { LocationQuery } from 'vue-router'

/** One side of a move between two places of the console, as the router reports it. */
export interface KnowledgePlace {
  readonly name: string | symbol | null | undefined
  readonly path: string
  readonly params: Readonly<Record<string, string | string[] | undefined>>
  readonly query: LocationQuery
}

/**
 * The session sheet stays open while the reader moves inside one project's Knowledge tab. Closing it
 * keeps the path, so a move that drops the session on the same path is not undone. A session that
 * belongs to one page, `carries` false, is left behind with it.
 */
export function sessionCarriedTo(from: KnowledgePlace, to: KnowledgePlace, carries: (session: string) => boolean = () => true): string | null {
  const session = from.query.session
  if (typeof session !== 'string' || !carries(session) || to.query.session !== undefined || to.path === from.path) return null
  const staysInKnowledge = to.name === 'project-detail' && to.params.tab === 'knowledge' && to.params.id === from.params.id
  return staysInKnowledge ? session : null
}
