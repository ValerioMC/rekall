import { pageChangeOf, verbOf } from '@/features/knowledge/lib/change-words'
import type { PageDiscussionTarget, Terminal } from '@/features/claude/model/terminal'
import type { KnowledgeChange, PendingChange } from '@/features/knowledge/model/change'
import type { ProjectSection } from '@/features/project/model/project-section'
import type { KnowledgeChangeId } from '@/model/branded'

export function pageTargetOf(page: Pick<ProjectSection, 'id'>): PageDiscussionTarget {
  return { kind: 'page', id: page.id }
}

export function changeTargetOf(change: Pick<KnowledgeChange, 'id'>): PageDiscussionTarget {
  return { kind: 'change', id: change.id }
}

/** A waiting page add or rewrite that no restructure run owns; anything else is not a page to talk over. */
export function isDiscussable(change: PendingChange): boolean {
  return change.subject === 'PAGE' && change.action !== 'REMOVE' && !change.runId
}

/** What a screen needs to offer a discussion: the one live on the project, why none can start, and whether one is starting. */
export interface DiscussionAccess {
  readonly live: PageDiscussionTarget | null
  readonly refusal: string | null
  readonly launching: boolean
}

export interface DiscussionSubject {
  readonly title: string
  readonly kind: string
  readonly area: string
}

/** What a discussion is about, in the words its header leads with; `null` once the page or proposal is gone. */
export function subjectOf(
  target: PageDiscussionTarget,
  sources: {
    readonly pages: readonly { readonly id: string; readonly title: string; readonly area: string }[]
    readonly changes: readonly KnowledgeChange[]
  }
): DiscussionSubject | null {
  if (target.kind === 'page') {
    const page = sources.pages.find((candidate) => candidate.id === target.id)
    return page ? { title: page.title, kind: 'Saved page', area: page.area } : null
  }
  const change = sources.changes.find((candidate) => candidate.id === target.id)
  if (!change) return null
  const area = change.after?.subject === 'PAGE' ? change.after.area : ''
  const kind = change.state === 'PENDING' ? `Waiting proposal · ${verbOf(change)}` : 'Reviewed proposal'
  return { title: change.title, kind, area }
}

/**
 * The waiting change the session has produced or revised since it started: the proposal itself for
 * a proposal, the rewrite of the page for a saved page. `null` while nothing waits from it.
 */
export function submittedChangeOf(
  session: Pick<Terminal, 'discussion' | 'startedAt'>,
  pending: readonly PendingChange[],
  pageTitle: string | null
): KnowledgeChangeId | null {
  const target = session.discussion
  if (!target) return null
  const change =
    target.kind === 'change'
      ? pending.find((candidate) => candidate.id === target.id)
      : pageTitle === null
        ? undefined
        : pageChangeOf(pending, pageTitle)
  if (!change || change.action === 'REMOVE') return null
  return Date.parse(change.updatedAt) >= Date.parse(session.startedAt) ? change.id : null
}
