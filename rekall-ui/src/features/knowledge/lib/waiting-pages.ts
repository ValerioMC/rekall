import { pageTitleKey, type ReferencePage } from '@/common/markdown/page-reference'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import type { PendingChange } from '@/features/knowledge/model/change'

function addsPage(change: PendingChange): boolean {
  return change.subject === 'PAGE' && change.action === 'ADD' && change.state === 'PENDING'
}

/** The pages a project would gain from its waiting changes, as references can name them. */
export function waitingPagesOf(pending: readonly PendingChange[]): readonly ReferencePage[] {
  return pending.filter(addsPage).map(({ title, after }) => ({
    title,
    contextTitle: after?.subject === 'PAGE' ? after.area : '',
    characters: after?.subject === 'PAGE' ? after.body.length : 0,
    waiting: true
  }))
}

/** Where the waiting change that adds the page of that title is read; a restructure's is read in its run. */
export function waitingPageAddress(pending: readonly PendingChange[], title: string): string | null {
  const change = pending.find((candidate) => addsPage(candidate) && pageTitleKey(candidate.title) === pageTitleKey(title))
  if (!change) return null
  return knowledgePath(
    change.projectId,
    change.runId ? { view: 'restructures', runId: change.runId } : { view: 'changes', changeId: change.id }
  )
}
