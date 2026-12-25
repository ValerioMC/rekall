import type { LocationQuery, LocationQueryRaw, RouteLocationRaw } from 'vue-router'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { securityQuery } from '@/features/vulnerability/lib/security-view'
import type { KnowledgeAddress } from '@/features/knowledge/model/knowledge-address'
import type { PageDiscussionTarget, Terminal, TerminalMode } from '@/features/claude/model/terminal'

/** The screen that holds the session sheet for a terminal opened on a project alone. */
export type SessionHome = 'knowledge' | 'security' | 'principles' | 'diagrams'

/** Where the route stands when a session is opened: enough to tell whether it is already the session's screen. */
export interface CurrentScreen {
  readonly name: string | symbol | null | undefined
  readonly params: Readonly<Record<string, string | string[] | undefined>>
  readonly query: LocationQuery
}

const KNOWLEDGE_MODES: ReadonlySet<TerminalMode> = new Set(['AUTOCONFIGURE', 'CONSOLIDATE', 'BLUEPRINT', 'SCAN_COMPONENTS', 'HARVEST', 'DISCUSS_PAGE', 'DISCUSS_KNOWLEDGE'])
const SECURITY_MODES: ReadonlySet<TerminalMode> = new Set(['INVENTORY', 'ASSESS', 'ASSESS_ALL'])

export function sessionHome(mode: TerminalMode): SessionHome {
  if (KNOWLEDGE_MODES.has(mode)) return 'knowledge'
  if (SECURITY_MODES.has(mode)) return 'security'
  if (mode === 'DISCUSS_PRINCIPLE') return 'principles'
  return 'diagrams'
}

/** Already on the session's screen, the sheet opens over what is shown; elsewhere, that screen opens with it. */
export function sessionHomeLocation(session: Pick<Terminal, 'id' | 'projectId' | 'mode' | 'discussion'>, current: CurrentScreen): RouteLocationRaw {
  const home = sessionHome(session.mode)
  if (session.discussion) return { path: knowledgePath(session.projectId, discussedAddress(session.discussion)), query: { session: session.id } }
  if (isShowing(home, session.projectId, current)) return { query: { ...current.query, session: session.id } }
  if (home === 'knowledge') return { path: knowledgePath(session.projectId), query: { session: session.id } }
  if (home === 'security') return { name: 'security', query: securityLocation(session) }
  return { name: home, query: { session: session.id } }
}

function discussedAddress(target: PageDiscussionTarget): KnowledgeAddress {
  return target.kind === 'page' ? { view: 'page', pageId: target.id, history: false } : { view: 'changes', changeId: target.id }
}

function isShowing(home: SessionHome, projectId: string, current: CurrentScreen): boolean {
  if (home === 'knowledge') return current.name === 'project-detail' && current.params.id === projectId && current.params.tab === 'knowledge'
  return current.name === home
}

function securityLocation(session: Pick<Terminal, 'id' | 'projectId' | 'mode'>): LocationQueryRaw {
  const tab = session.mode === 'INVENTORY' ? 'dependencies' : 'exposures'
  return { ...securityQuery({}, { kind: 'project', projectId: session.projectId, tab }), session: session.id }
}
