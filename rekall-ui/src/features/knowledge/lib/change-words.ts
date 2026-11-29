import type { ChangeAction, ChangeSubject, PendingChange } from '@/features/knowledge/model/change'
import type { KnowledgeChangeId } from '@/model/branded'

export const SUBJECT_WORD: Readonly<Record<ChangeSubject, string>> = {
  PAGE: 'page',
  COORDINATE: 'entry',
  COMPONENT: 'component',
  BLUEPRINT: 'blueprint'
}

const VERB: Readonly<Record<ChangeAction, Readonly<Record<ChangeSubject, string>>>> = {
  ADD: { PAGE: 'New page', COORDINATE: 'New entry', COMPONENT: 'New component', BLUEPRINT: 'New blueprint' },
  REWRITE: { PAGE: 'Rewrite page', COORDINATE: 'Change entry', COMPONENT: 'Rewrite component', BLUEPRINT: 'Rewrite blueprint' },
  REMOVE: { PAGE: 'Remove page', COORDINATE: 'Remove entry', COMPONENT: 'Remove component', BLUEPRINT: 'Remove blueprint' }
}

/** What a change does, in the two words a list row leads with. */
export function verbOf(change: { readonly action: ChangeAction; readonly subject: ChangeSubject }): string {
  return VERB[change.action][change.subject]
}

/** Why a waiting change cannot be accepted, and the change to look at first when there is one. */
export interface Hold {
  readonly text: string
  readonly first: { readonly changeId: KnowledgeChangeId; readonly page: string } | null
}

export function holdOf(change: PendingChange): Hold | null {
  if (change.stale) {
    const what =
      change.action === 'ADD' ? 'it can no longer be added as proposed' : `the ${SUBJECT_WORD[change.subject]} is not as it was when this was proposed`
    return { text: `Out of date: ${what}. Reject it, or run Restructure to have it proposed again.`, first: null }
  }
  const blocker = change.blocker
  if (!blocker) return null
  if (blocker.kind === 'PAGE_WAITING') {
    return { text: 'Needs the new page first.', first: { changeId: blocker.changeId, page: blocker.page } }
  }
  return { text: `The new page ${blocker.page} was rejected, so this entry has no page. Reject it.`, first: null }
}

/** The waiting rewrite or removal of the page of that title, if one waits. */
export function pageChangeOf(pending: readonly PendingChange[], title: string): PendingChange | null {
  const wanted = title.toLowerCase()
  return (
    pending.find((change) => change.subject === 'PAGE' && change.action !== 'ADD' && change.title.toLowerCase() === wanted) ?? null
  )
}
