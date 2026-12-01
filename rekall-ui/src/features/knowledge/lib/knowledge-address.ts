import type { KnowledgeAddress } from '@/features/knowledge/model/knowledge-address'
import { asKnowledgeChangeId, asKnowledgeEntryId, asKnowledgeRunId, asProjectComponentId, asProjectSectionId, type ProjectId } from '@/model/branded'

export interface KnowledgeSegments {
  readonly view?: string
  readonly record?: string
  readonly sub?: string
  /** The `entry` query: the entry to mark on a page. */
  readonly entry?: string
}

/** The view the path segments after `/knowledge` name; anything unknown is the tab itself. */
export function knowledgeAddressOf({ view, record, sub, entry }: KnowledgeSegments): KnowledgeAddress {
  const history = sub === 'history'
  if (view === 'places') return { view: 'places' }
  if (view === 'changes' && record === 'restructures') return { view: 'restructures', runId: sub ? asKnowledgeRunId(sub) : null }
  if (view === 'changes') return { view: 'changes', changeId: record ? asKnowledgeChangeId(record) : null }
  if (view === 'page' && record) {
    const entryId = entry ? asKnowledgeEntryId(entry) : undefined
    return { view: 'page', pageId: asProjectSectionId(record), history, entryId }
  }
  if (view === 'component' && record) return { view: 'component', componentId: asProjectComponentId(record), history }
  return { view: 'first' }
}

export function knowledgePath(projectId: ProjectId, address: KnowledgeAddress = { view: 'first' }): string {
  const tab = `/projects/${projectId}/knowledge`
  if (address.view === 'first') return tab
  if (address.view === 'places') return `${tab}/places`
  if (address.view === 'changes') return `${tab}/changes${address.changeId ? `/${address.changeId}` : ''}`
  if (address.view === 'restructures') return `${tab}/changes/restructures${address.runId ? `/${address.runId}` : ''}`
  const record = address.view === 'page' ? address.pageId : address.componentId
  const marked = address.view === 'page' && address.entryId ? `?entry=${address.entryId}` : ''
  return `${tab}/${address.view}/${record}${address.history ? '/history' : ''}${marked}`
}
