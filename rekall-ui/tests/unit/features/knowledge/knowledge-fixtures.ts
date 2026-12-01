import type { KnowledgeChange, PendingChange, SettledChange } from '@/features/knowledge/model/change'
import type { Entry } from '@/features/knowledge/model/entry'
import type { KnowledgeVersion, PageState } from '@/features/knowledge/model/version'
import type { ProjectComponent } from '@/features/project/model/project-component'
import type { ProjectSection } from '@/features/project/model/project-section'
import type { SectionContext } from '@/features/project/model/section-context'
import {
  asKnowledgeChangeId,
  asKnowledgeRunId,
  asKnowledgeEntryId,
  asKnowledgeVersionId,
  asProjectComponentId,
  asProjectId,
  asProjectSectionId,
  asSectionContextId
} from '@/model/branded'

export const PROJECT = asProjectId('p-1')
export const AREA = asSectionContextId('a-1')
const WHEN = '2026-11-20T10:00:00Z'

export const operations: SectionContext = { id: AREA, projectId: PROJECT, title: 'Operations', position: 0, createdAt: WHEN, updatedAt: WHEN }

export function page(id: string, title: string, position = 0, bodyMarkdown = 'Text.'): ProjectSection {
  return { id: asProjectSectionId(id), projectId: PROJECT, contextId: AREA, title, bodyMarkdown, position, createdAt: WHEN, updatedAt: WHEN }
}

export function component(id: string, position = 0): ProjectComponent {
  return {
    id: asProjectComponentId(id),
    projectId: PROJECT,
    name: id,
    folder: `/work/${id}`,
    summary: `About ${id}`,
    description: '## Purpose\nIt works.\n\n## Interfaces\nOne route.',
    position,
    createdAt: WHEN,
    updatedAt: WHEN
  }
}

export function entry(id: string, over: Partial<Entry> = {}): Entry {
  return {
    id: asKnowledgeEntryId(id),
    projectId: PROJECT,
    sectionId: asProjectSectionId('s-1'),
    name: id,
    address: `https://grafana.vega.example/d/${id}`,
    environment: '',
    note: '',
    projectConnectionId: null,
    connectionLabel: null,
    sourceTaskId: null,
    sourceTaskCode: null,
    position: 0,
    ...over
  }
}

export function pageVersion(id: string, state: Partial<PageState> = {}): KnowledgeVersion {
  return {
    id: asKnowledgeVersionId(id),
    projectId: PROJECT,
    recordId: 's-1',
    snapshot: { subject: 'PAGE', title: 'Monitoring', area: 'Operations', body: 'Old text.', entries: [], ...state },
    reason: 'Replaced by an accepted rewrite',
    sourceTaskCodes: ['VG-12'],
    createdAt: WHEN
  }
}

function proposedRewrite(id: string, title: string): KnowledgeChange {
  return {
    id: asKnowledgeChangeId(id),
    projectId: PROJECT,
    subject: 'PAGE',
    action: 'REWRITE',
    title,
    before: { subject: 'PAGE', title, area: 'Operations', body: 'Text.' },
    after: { subject: 'PAGE', title, area: 'Operations', body: 'New text.' },
    reason: 'Local metrics were missing.',
    sourceTaskCodes: ['VG-30'],
    state: 'PENDING',
    status: 'WAITING',
    runId: null,
    updatedAt: WHEN,
    decidedAt: null
  }
}

export function pageRewrite(id: string, title: string, over: Partial<PendingChange> = {}): PendingChange {
  return { ...proposedRewrite(id, title), stale: false, blocker: null, ...over }
}

export function settled(id: string, over: Partial<SettledChange> = {}): SettledChange {
  return { ...proposedRewrite(id, 'Deployment'), state: 'ACCEPTED', status: 'ACCEPTED', decidedAt: WHEN, restorableVersionId: null, trial: null, ...over }
}

export const RUN = asKnowledgeRunId('run-1')

/** A change a restructure proposed: waiting, or applied and on trial, kept or reverted. */
export function runChange(id: string, title: string, status: SettledChange['status'], over: Partial<SettledChange> = {}): SettledChange {
  return { ...settled(id, { title, status, runId: RUN, trial: { alsoReverts: [], editedSince: false, refusal: null } }), ...over }
}

export function waitingRunChange(id: string, title: string): PendingChange {
  return pageRewrite(id, title, { runId: RUN })
}
