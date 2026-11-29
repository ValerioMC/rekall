import type { KnowledgeAddress } from '@/features/knowledge/model/knowledge-address'
import { asKnowledgeChangeId, asProjectComponentId, asProjectSectionId, type ProjectId } from '@/model/branded'

export interface KnowledgeSegments {
  readonly view?: string
  readonly record?: string
  readonly sub?: string
}

/** The view the path segments after `/knowledge` name; anything unknown is the tab itself. */
export function knowledgeAddressOf({ view, record, sub }: KnowledgeSegments): KnowledgeAddress {
  const history = sub === 'history'
  if (view === 'places') return { view: 'places' }
  if (view === 'changes') return { view: 'changes', changeId: record ? asKnowledgeChangeId(record) : null }
  if (view === 'page' && record) return { view: 'page', pageId: asProjectSectionId(record), history }
  if (view === 'component' && record) return { view: 'component', componentId: asProjectComponentId(record), history }
  return { view: 'first' }
}

export function knowledgePath(projectId: ProjectId, address: KnowledgeAddress = { view: 'first' }): string {
  const tab = `/projects/${projectId}/knowledge`
  if (address.view === 'first') return tab
  if (address.view === 'places') return `${tab}/places`
  if (address.view === 'changes') return `${tab}/changes${address.changeId ? `/${address.changeId}` : ''}`
  const record = address.view === 'page' ? address.pageId : address.componentId
  return `${tab}/${address.view}/${record}${address.history ? '/history' : ''}`
}
