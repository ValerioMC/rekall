import { canDictateOrSpeak } from '@/features/voice/api/voice.api'
import type { RouteLocation } from 'vue-router'
import type { Company, Project, Task } from '@/features/catalog/model/catalog'
import { knowledgeAddressOf } from '@/features/knowledge/lib/knowledge-address'
import type { KnowledgeAddress } from '@/features/knowledge/model/knowledge-address'
import type { RekallDocument } from '@/features/notes/model/document'
import { PROJECT_TAB_LABEL, projectTabOf, type ProjectTab } from '@/features/project/model/project-page'
import type { ProjectComponent } from '@/features/project/model/project-component'
import type { ProjectSection } from '@/features/project/model/project-section'
import { helpContextOf } from '@/features/settings/model/help-context'
import { SETTINGS_SECTION_LABEL, settingsSectionOf } from '@/features/settings/model/settings-section'
import { TASK_TAB_LABEL, taskTabOf, type TaskTab } from '@/features/task/model/task-tab'
import { locationFromQuery, type ConsoleLocation, type PaneFocus } from '@/model/console-location'
import { asProjectId, type ProjectId } from '@/model/branded'

export const PLACE_KINDS = ['task', 'plan', 'decision', 'deviation', 'note', 'knowledge', 'diagram', 'session', 'project', 'screen'] as const

export type PlaceKind = (typeof PLACE_KINDS)[number]

/** How a trail entry reads: what was there, where it sits, and the icon it takes. */
export interface PlaceName {
  readonly title: string
  readonly context: string | null
  readonly kind: PlaceKind
}

/** A gone place is one whose task or project the loaded catalog no longer holds: it reads by its stored name. */
export interface Place extends PlaceName {
  readonly gone: boolean
}

export type PlaceAddress = Pick<RouteLocation, 'name' | 'params' | 'query' | 'path'>

/** What the console already holds to name a place by. `loaded` is false until the catalog first arrives. */
export interface PlaceCatalog {
  readonly loaded: boolean
  readonly tasks: readonly Pick<Task, 'id' | 'code' | 'projectTitle' | 'companyName'>[]
  readonly projects: readonly Pick<Project, 'id' | 'title' | 'companyName'>[]
  readonly companies: readonly Pick<Company, 'id' | 'name'>[]
  readonly documents: readonly Pick<RekallDocument, 'id' | 'title'>[]
  sectionsOf(projectId: ProjectId): readonly Pick<ProjectSection, 'id' | 'title'>[]
  componentsOf(projectId: ProjectId): readonly Pick<ProjectComponent, 'id' | 'name'>[]
}

const PANE_LABEL: Readonly<Record<PaneFocus, string>> = {
  note: 'Notes',
  description: 'Description',
  steps: 'Plan',
  wrapup: 'Wrapup',
  deviation: 'Deviations',
  terminal: 'Terminal',
  chat: 'Chat'
}

const PANE_KIND: Readonly<Record<PaneFocus, PlaceKind>> = {
  note: 'note',
  description: 'task',
  steps: 'plan',
  wrapup: 'task',
  deviation: 'deviation',
  terminal: 'session',
  chat: 'session'
}

const TASK_TAB_KIND: Readonly<Record<TaskTab, PlaceKind>> = {
  description: 'task',
  decisions: 'decision',
  plan: 'plan',
  changes: 'task',
  wrapup: 'task',
  notes: 'note',
  time: 'task',
  deviations: 'deviation'
}

const PROJECT_TAB_KIND: Readonly<Record<ProjectTab, PlaceKind>> = {
  tasks: 'project',
  blueprint: 'knowledge',
  knowledge: 'knowledge',
  principles: 'knowledge',
  diagrams: 'diagram',
  deployment: 'project',
  connections: 'project',
  settings: 'project'
}

const SCREEN_TITLE: Readonly<Record<string, string>> = {
  review: 'Review',
  'review-knowledge': 'Review · Knowledge',
  projects: 'Projects',
  connections: 'Connections',
  report: 'Time',
  calendar: 'Calendar',
  'provider-report': 'Provider tokens',
  diagrams: 'Diagrams',
  exports: 'Exports',
  claude: 'Claude files',
  principles: 'Principles',
  security: 'Security'
}

/**
 * Names a trail entry from its address and the catalog. A place whose task or project is missing
 * reads by `stored`, the name recorded when it was visited, and is gone once the catalog has loaded.
 */
export function namePlace(address: PlaceAddress, catalog: PlaceCatalog, stored: PlaceName | null): Place {
  if (address.name === 'task') return nameTaskTab(address, catalog, stored)
  if (address.name === 'console') return nameConsoleLocation(address, catalog, stored)
  if (address.name === 'project-summary' || address.name === 'project-detail') return nameProjectPage(address, catalog, stored)
  return { ...nameScreen(address, catalog), gone: false }
}

function nameTaskTab(address: PlaceAddress, catalog: PlaceCatalog, stored: PlaceName | null): Place {
  const tab = taskTabOf(paramOf(address, 'tab'))
  const noteTitle = tab === 'notes' ? documentTitleOf(catalog, paramOf(address, 'noteId') ?? null) : null
  const part = noteTitle === null ? TASK_TAB_LABEL[tab] : `Notes · ${noteTitle}`
  return taskPlace(catalog, paramOf(address, 'id') ?? null, { part, kind: TASK_TAB_KIND[tab] }, stored)
}

function nameConsoleLocation(address: PlaceAddress, catalog: PlaceCatalog, stored: PlaceName | null): Place {
  const location = locationFromQuery(address.query)
  if (location?.taskId) {
    return taskPlace(catalog, location.taskId, { part: paneLabelOf(location, catalog), kind: PANE_KIND[location.pane] }, stored)
  }
  const title = location?.pane === 'chat' ? 'Chat' : 'Console'
  return { title, context: null, kind: 'session', gone: false }
}

function paneLabelOf(location: ConsoleLocation, catalog: PlaceCatalog): string {
  if (location.pane === 'deviation' && location.deviationStep !== null) return `Deviation of step ${location.deviationStep}`
  const noteTitle = location.pane === 'note' ? documentTitleOf(catalog, location.documentId) : null
  return noteTitle === null ? PANE_LABEL[location.pane] : `Notes · ${noteTitle}`
}

/** What a task place shows: the tab or pane's name and the kind it reads as. */
interface TaskPart {
  readonly part: string
  readonly kind: PlaceKind
}

function taskPlace(catalog: PlaceCatalog, taskId: string | null, { part, kind }: TaskPart, stored: PlaceName | null): Place {
  const task = catalog.tasks.find((candidate) => candidate.id === taskId)
  if (!task) return missingPlace(catalog, stored, { title: `Task · ${part}`, context: null, kind })
  return { title: `${task.code} · ${part}`, context: `${task.companyName} / ${task.projectTitle}`, kind, gone: false }
}

function nameProjectPage(address: PlaceAddress, catalog: PlaceCatalog, stored: PlaceName | null): Place {
  const projectId = asProjectId(paramOf(address, 'id') ?? '')
  const project = catalog.projects.find((candidate) => candidate.id === projectId)
  if (!project) return missingPlace(catalog, stored, { title: 'Project', context: null, kind: 'project' })
  const parts = address.name === 'project-summary' ? ['Summary'] : projectDetailParts(address, catalog, projectId)
  const kind = address.name === 'project-summary' ? 'project' : PROJECT_TAB_KIND[projectTabOf(paramOf(address, 'tab'))]
  const named: PlaceName = {
    title: [project.title, ...(parts ?? [PROJECT_TAB_LABEL.knowledge])].join(' · '),
    context: project.companyName,
    kind
  }
  return { ...(parts === null && stored ? stored : named), gone: false }
}

/** The tab and the knowledge record the address names; null when that record is not in the catalog. */
function projectDetailParts(address: PlaceAddress, catalog: PlaceCatalog, projectId: ProjectId): string[] | null {
  const tab = projectTabOf(paramOf(address, 'tab'))
  if (tab !== 'knowledge') return [PROJECT_TAB_LABEL[tab]]
  const knowledge = knowledgeAddressOf({ view: paramOf(address, 'view'), record: paramOf(address, 'record'), sub: paramOf(address, 'sub') })
  const viewTitle = knowledgeViewTitleOf(knowledge, catalog, projectId)
  if (viewTitle === undefined) return [PROJECT_TAB_LABEL.knowledge]
  return viewTitle === null ? null : [PROJECT_TAB_LABEL.knowledge, viewTitle]
}

/** Undefined while the tab has no page to open on, null when the address names a record the catalog does not hold. */
function knowledgeViewTitleOf(knowledge: KnowledgeAddress, catalog: PlaceCatalog, projectId: ProjectId): string | null | undefined {
  if (knowledge.view === 'page') return catalog.sectionsOf(projectId).find((section) => section.id === knowledge.pageId)?.title ?? null
  if (knowledge.view === 'component') {
    return catalog.componentsOf(projectId).find((component) => component.id === knowledge.componentId)?.name ?? null
  }
  if (knowledge.view === 'places') return 'Where to find it'
  if (knowledge.view === 'changes' || knowledge.view === 'restructures') return 'Changes'
  return catalog.sectionsOf(projectId)[0]?.title
}

function missingPlace(catalog: PlaceCatalog, stored: PlaceName | null, placeholder: PlaceName): Place {
  return { ...(stored ?? placeholder), gone: catalog.loaded }
}

function nameScreen(address: PlaceAddress, catalog: PlaceCatalog): PlaceName {
  if (address.name === 'settings') return { title: settingsTitleOf(address), context: null, kind: 'screen' }
  if (address.name === 'companies') return { title: companiesTitleOf(address, catalog), context: null, kind: 'screen' }
  const title = typeof address.name === 'string' ? SCREEN_TITLE[address.name] : undefined
  const kind = address.name === 'diagrams' ? 'diagram' : address.name === 'review-knowledge' ? 'knowledge' : 'screen'
  return { title: title ?? address.path, context: null, kind }
}

function settingsTitleOf(address: PlaceAddress): string {
  const section = settingsSectionOf(paramOf(address, 'section'), canDictateOrSpeak())
  const topic = paramOf(address, 'topic')
  const parts = ['Settings', SETTINGS_SECTION_LABEL[section]]
  return (section === 'help' && topic ? [...parts, helpContextOf(topic).label] : parts).join(' · ')
}

function companiesTitleOf(address: PlaceAddress, catalog: PlaceCatalog): string {
  const company = catalog.companies.find((candidate) => candidate.id === paramOf(address, 'id'))
  return company ? `Companies · ${company.name}` : 'Companies'
}

function documentTitleOf(catalog: PlaceCatalog, documentId: string | null): string | null {
  return catalog.documents.find((document) => document.id === documentId)?.title ?? null
}

function paramOf(address: PlaceAddress, key: string): string | undefined {
  const value = address.params[key]
  const first = Array.isArray(value) ? value[0] : value
  return first ? first : undefined
}
