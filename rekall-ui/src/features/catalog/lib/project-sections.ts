import { plural } from '@/features/connection/lib/connection-impact'
import { PROJECT_TABS, PROJECT_TAB_LABEL, type ProjectTab } from '@/features/project/model/project-page'

export interface SectionBinding {
  readonly label: string
  readonly hasCredential: boolean
}

/** What each page of a project holds today, read from the stores the project page loads. */
export interface SectionFacts {
  readonly openTasks: number
  readonly waitingTasks: number
  readonly underWayTasks: number
  readonly hasBlueprint: boolean
  readonly pages: number
  readonly components: number
  readonly pendingChanges: number
  readonly principles: number
  readonly diagrams: number
  readonly graphs: number
  readonly bindings: readonly SectionBinding[]
  readonly hasFolder: boolean
  readonly taskKey: string
  readonly autoCommit: boolean
}

/** One row of the sections ledger: where it goes, what it holds and what waits on the reader in it. */
export interface SectionRow {
  readonly tab: ProjectTab
  readonly label: string
  readonly line: string
  readonly count: string
  readonly waiting: number
  readonly attention: boolean
}

type SectionRule = (facts: SectionFacts) => Omit<SectionRow, 'tab' | 'label'>

const SHOWN_BINDINGS = 2

const RULES: Readonly<Record<ProjectTab, SectionRule>> = {
  tasks: (facts) => ({
    line: tasksLine(facts),
    count: `${facts.openTasks} open`,
    waiting: facts.waitingTasks,
    attention: false
  }),
  blueprint: (facts) => ({
    line: facts.hasBlueprint ? 'What is written about the project' : 'Not written yet',
    count: facts.hasBlueprint ? '' : 'empty',
    waiting: 0,
    attention: false
  }),
  knowledge: (facts) => ({
    line: facts.pages + facts.components === 0 ? 'Nothing written yet' : `${plural(facts.pages, 'page')} and ${plural(facts.components, 'component')}`,
    count: countOrBlank(facts.pages + facts.components),
    waiting: facts.pendingChanges,
    attention: false
  }),
  principles: (facts) => ({
    line: facts.principles ? plural(facts.principles, 'principle') : 'None yet',
    count: countOrBlank(facts.principles),
    waiting: 0,
    attention: false
  }),
  diagrams: (facts) => ({
    line: facts.diagrams ? plural(facts.diagrams, 'diagram') : 'None yet',
    count: countOrBlank(facts.diagrams),
    waiting: 0,
    attention: false
  }),
  deployment: (facts) => ({
    line: facts.graphs ? plural(facts.graphs, 'deployment graph') : 'No graph set up',
    count: countOrBlank(facts.graphs),
    waiting: 0,
    attention: false
  }),
  connections: (facts) => ({
    line: connectionsLine(facts.bindings),
    count: countOrBlank(facts.bindings.length),
    waiting: 0,
    attention: facts.bindings.some((binding) => !binding.hasCredential)
  }),
  settings: (facts) => ({
    line: `${facts.hasFolder ? 'Folder set' : 'No folder'}, task key ${facts.taskKey}, auto-commit ${facts.autoCommit ? 'on' : 'off'}`,
    count: '',
    waiting: 0,
    attention: false
  })
}

/** The ledger's rows, in the order and under the names of the project's own tabs. */
export function sectionRows(facts: SectionFacts): SectionRow[] {
  return PROJECT_TABS.map((tab) => ({ tab, label: PROJECT_TAB_LABEL[tab], ...RULES[tab](facts) }))
}

function countOrBlank(count: number): string {
  return count > 0 ? String(count) : ''
}

function tasksLine(facts: SectionFacts): string {
  const parts = [
    ...(facts.waitingTasks ? [`${plural(facts.waitingTasks, 'task')} waiting for you`] : []),
    ...(facts.underWayTasks ? [`${facts.underWayTasks} under way`] : [])
  ]
  return parts.length ? parts.join(', ') : 'Nothing under way'
}

function connectionsLine(bindings: readonly SectionBinding[]): string {
  if (!bindings.length) return 'Nothing bound'
  const names = bindings.slice(0, SHOWN_BINDINGS).map((binding) => binding.label)
  const more = bindings.length - names.length
  const missing = bindings.filter((binding) => !binding.hasCredential).length
  const named = more > 0 ? `${names.join(', ')} and ${more} more` : names.join(', ')
  return missing ? `${named}, ${plural(missing, 'credential')} missing` : named
}
