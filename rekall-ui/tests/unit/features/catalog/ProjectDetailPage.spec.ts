import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useHeaderAnchor } from '@/composables/useHeaderAnchor'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import ProjectDetailPage from '@/features/catalog/components/ProjectDetailPage.vue'
import * as sectionsApi from '@/features/project/api/project-sections.api'
import * as componentsApi from '@/features/project/api/project-components.api'
import * as catalogApi from '@/features/catalog/api/catalog.api'
import * as graphsApi from '@/features/graph/api/deployment-graphs.api'
import * as connectionsApi from '@/features/connection/api/connections.api'
import * as diagramsApi from '@/features/diagram/api/diagrams.api'
import * as terminalApi from '@/features/claude/api/terminal.api'
import * as entriesApi from '@/features/knowledge/api/entries.api'
import * as coverageApi from '@/features/knowledge/api/coverage.api'
import * as versionsApi from '@/features/knowledge/api/versions.api'
import * as changesApi from '@/features/knowledge/api/changes.api'
import * as principlesApi from '@/features/principles/api/principles.api'
import { pageRewrite } from '../knowledge/knowledge-fixtures'
import { useConsoleStore } from '@/stores/console.store'
import { mountWithHeaderChrome } from '../../support/mountWithHeaderChrome'
import { task as workTask } from '../project/project-task-fixtures'
import type { Company, Project } from '@/features/catalog/model/catalog'
import type { ProjectSection } from '@/features/project/model/project-section'
import type { SectionContext } from '@/features/project/model/section-context'
import type { ProjectConnection } from '@/features/connection/model/connection'
import type { CompanyId, ConnectionId, ProjectConnectionId, ProjectId, ProjectSectionId, SectionContextId } from '@/model/branded'

vi.mock('@/features/project/api/project-sections.api')
vi.mock('@/features/project/api/project-components.api')
vi.mock('@/features/connection/api/connections.api')
vi.mock('@/features/diagram/api/diagrams.api')
vi.mock('@/features/diagram/composables/useDiagramStream', () => ({ useDiagramStream: vi.fn() }))
vi.mock('@/features/claude/api/terminal.api')
vi.mock('@/features/graph/api/deployment-graphs.api')
vi.mock('@/features/knowledge/api/entries.api')
vi.mock('@/features/knowledge/api/coverage.api')
vi.mock('@/features/knowledge/api/changes.api')
vi.mock('@/features/knowledge/api/versions.api')
vi.mock('@/features/principles/api/principles.api')
vi.mock('@/features/catalog/api/catalog.api', () => ({ fetchProjectRepository: vi.fn().mockResolvedValue({ isRepository: false }) }))

const PROJECT = 'p-1' as ProjectId

const project: Project = {
  id: PROJECT,
  companyId: 'c-1' as CompanyId,
  companyName: 'Acme',
  taskCount: 1,
  title: 'Vega',
  label: 'vega',
  taskKey: 'VG',
  anchor: 'project:vega',
  status: 'ACTIVE',
  icon: 'folder',
  iconImageVersion: null,
  description: null,
  blueprintMarkdown: '# Blueprint text',
  repoFolder: null,
  autoCommit: false,
  mainBranch: null,
  pullRequestFlow: false,
  knowledgeProposals: false,
  reviewSessionWrites: false,
  autoApproveSteps: false, livePreview: false,
  updatedAt: '2026-10-05T10:00:00Z'
}

const OTHER = 'p-2' as ProjectId

const other: Project = { ...project, id: OTHER, title: 'Atlas', label: 'atlas', taskKey: 'AT', anchor: 'project:atlas' }

const task = workTask('t-1', { projectId: PROJECT, title: 'Build the report' })

const CONTEXT = 'c-1' as SectionContextId

const operations: SectionContext = {
  id: CONTEXT,
  projectId: PROJECT,
  title: 'Operations',
  position: 0,
  createdAt: '2026-10-05T10:00:00Z',
  updatedAt: '2026-10-05T10:00:00Z'
}

const deployment: ProjectSection = {
  id: 's-1' as ProjectSectionId,
  projectId: PROJECT,
  contextId: CONTEXT,
  title: 'Deployment',
  bodyMarkdown: 'Blue-green.',
  position: 0,
  createdAt: '2026-10-05T10:00:00Z',
  updatedAt: '2026-10-05T10:00:00Z'
}

const MarkdownStub = { props: ['modelValue'], template: '<div data-testid="markdown">{{ modelValue }}</div>' }

let pinia: Pinia
let wrapper: VueWrapper | null = null
let routerUnderTest: Router | null = null

async function render(tab?: string, view?: string): Promise<VueWrapper> {
  const router = (routerUnderTest = createRouter({ history: createMemoryHistory(), routes: [{ path: '/connections/:id?', name: 'connections', component: { template: '<div />' } }, { path: '/:p(.*)*', component: { template: '<div />' } }] }))
  const store = useConsoleStore()
  store.isLoading = false
  store.projects = [project, other]
  store.companies = [{ id: project.companyId, name: 'Acme' } as unknown as Company]
  store.tasks = [task]
  wrapper = mountWithHeaderChrome(ProjectDetailPage, {
    props: { id: PROJECT, tab, view } as never,
    global: { plugins: [pinia, router], stubs: { AppMarkdownEditor: MarkdownStub, HeaderStatus: true } }
  }) as unknown as VueWrapper
  await settle()
  return wrapper
}

async function settle(): Promise<void> {
  await flushPromises()
  await vi.dynamicImportSettled()
  await flushPromises()
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  vi.mocked(sectionsApi.fetchProjectSections).mockResolvedValue([deployment])
  vi.mocked(sectionsApi.fetchSectionContexts).mockResolvedValue([operations])
  vi.mocked(componentsApi.fetchProjectComponents).mockResolvedValue([])
  vi.mocked(graphsApi.fetchDeploymentGraphs).mockResolvedValue([])
  vi.mocked(connectionsApi.fetchProjectConnections).mockResolvedValue([])
  vi.mocked(connectionsApi.fetchConnections).mockResolvedValue([])
  vi.mocked(diagramsApi.fetchDiagrams).mockResolvedValue([])
  vi.mocked(diagramsApi.fetchDiagramDriftSummaries).mockResolvedValue([])
  vi.mocked(terminalApi.fetchTerminals).mockResolvedValue([])
  vi.mocked(diagramsApi.fetchDiagramDrift).mockResolvedValue({
    diagramId: 'd-1' as never,
    status: 'FRESH',
    commitHash: null,
    currentHead: null,
    canRelinkLines: false,
    driftedLinks: []
  })
  vi.mocked(entriesApi.fetchEntries).mockResolvedValue([])
  vi.mocked(coverageApi.fetchCoverage).mockResolvedValue({ executed: 0, covered: 0, due: 0 })
  vi.mocked(versionsApi.fetchVersions).mockResolvedValue([])
  vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [], settled: [] })
  vi.mocked(principlesApi.fetchProjectPrinciples).mockResolvedValue({
    setIds: [],
    principleIds: [],
    leftOutIds: [],
    groups: [],
    totalCharacters: 0
  })
  vi.mocked(principlesApi.fetchPrincipleSets).mockResolvedValue([])
  vi.mocked(catalogApi.fetchProjectRepository).mockResolvedValue({ isRepository: false } as never)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('the project page', () => {
  it('opens on the tasks of the project, as the ledger', async () => {
    const page = await render()

    expect(page.find('[data-testid="tasks-section"]').exists()).toBe(true)
    await page.get('[data-testid="tasks-section"] [data-testid="sub-nav-open"]').trigger('click')
    expect(page.find('[data-testid="task-ledger"]').text()).toContain('Build the report')
    expect(page.get('[data-testid="sub-nav-tasks"]').attributes('aria-selected')).toBe('true')
  })

  it('carries the anchor to copy in its header and no terminal to open', async () => {
    const page = await render()

    expect(page.find('[data-testid="copy-project-anchor"]').exists()).toBe(true)
    expect(page.find('[data-testid="launch-claude-code"]').exists()).toBe(false)
  })

  it('names the project in its first row and hands the persistent header its anchor', async () => {
    const page = await render()

    expect(page.get('[data-testid="scope-trigger-title"]').text()).toBe('Vega')
    expect(useHeaderAnchor().value).toBe('project:vega')
  })

  it('moves to another project from the switcher and stays on the tab that is open', async () => {
    const page = await render('knowledge')
    const push = vi.spyOn(routerUnderTest!, 'push')

    await page.get('[data-testid="scope-trigger"]').trigger('click')
    const atlas = page.findAll('[data-testid="scope-project"]').find((row) => row.text().includes('Atlas'))!
    await atlas.trigger('click')

    expect(push).toHaveBeenCalledWith(`/projects/${OTHER}/knowledge`)
  })

  it('opens the page the route names in place of the tasks', async () => {
    const page = await render('knowledge')
    const workspace = page.get('[data-testid="project-workspace"]')
    expect(workspace.find('[data-testid="knowledge-tab"]').exists()).toBe(true)
    expect(workspace.find('[data-testid="tasks-section"]').exists()).toBe(false)

    await page.setProps({ tab: 'connections' })
    await settle()
    expect(workspace.find('[data-testid="project-connections"]').exists()).toBe(true)

    await page.setProps({ tab: 'settings' })
    await settle()
    expect(workspace.find('[data-testid="project-description"]').exists()).toBe(true)
    const replace = vi.spyOn(routerUnderTest!, 'replace')
    await page.get('[data-testid="settings-rail-repository"]').trigger('click')
    expect(replace).toHaveBeenCalledWith(`/projects/${PROJECT}/settings/repository`)
    await page.setProps({ view: 'repository' })
    await settle()
    expect(workspace.find('[data-testid="project-repo-folder"]').exists()).toBe(true)

    await page.setProps({ tab: 'blueprint' })
    await settle()
    expect(workspace.find('[data-testid="blueprint-pane"]').exists()).toBe(true)
  })

  it('counts the waiting knowledge changes on the tab, amber only while the tab asks nothing else', async () => {
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [pageRewrite('c-1', 'Deployment')], settled: [] })
    const page = await render('knowledge')
    const count = () => page.get('[data-testid="sub-nav-knowledge"] [data-testid="sub-nav-count"]')

    expect(count().text()).toBe('1')
    expect(count().classes()).toContain('bg-accent')

    await page.setProps({ view: 'changes' } as never)
    await settle()
    expect(count().classes()).not.toContain('bg-accent')

    await page.setProps({ tab: 'tasks', view: undefined } as never)
    await settle()
    expect(count().classes()).not.toContain('bg-accent')
  })

  it('loads what the tabs count, and marks connections that lack a credential', async () => {
    const unsigned = {
      id: 'b-1' as ProjectConnectionId,
      connectionId: 'k-1' as ConnectionId,
      projectId: PROJECT,
      kind: 'GITLAB',
      label: 'billing',
      title: 'GitLab',
      baseUrl: 'https://gitlab.example.com',
      kubeContext: null,
      target: 'acme/billing',
      taskManager: false,
      credentialSetAt: null
    } satisfies ProjectConnection
    vi.mocked(connectionsApi.fetchProjectConnections).mockResolvedValue([unsigned])
    const page = await render()

    expect(componentsApi.fetchProjectComponents).toHaveBeenCalledWith(PROJECT)
    const count = (tab: string): string => page.get(`[data-testid="sub-nav-${tab}"] [data-testid="sub-nav-count"]`).text()
    expect(count('connections')).toBe('1')
    expect(page.get('[data-testid="sub-nav-connections"] [data-testid="sub-nav-count"]').classes()).toContain('bg-accent')
    expect(page.find('[data-testid="sub-nav-knowledge"] [data-testid="sub-nav-count"]').exists()).toBe(false)
  })

  it('shows one Knowledge tab in place of the pages and the components', async () => {
    const page = await render('knowledge')

    expect(page.find('[data-testid="sub-nav-pages"]').exists()).toBe(false)
    expect(page.find('[data-testid="sub-nav-components"]').exists()).toBe(false)
    expect(page.get('[data-testid="sub-nav-knowledge"]').attributes('aria-selected')).toBe('true')
    expect(page.get('[data-testid="section-heading"]').text()).toBe('Deployment')
  })

  it('shows the blueprint’s history at its address', async () => {
    const page = await render('blueprint', 'history')

    expect(versionsApi.fetchVersions).toHaveBeenCalledWith(PROJECT)
    expect(page.get('[data-testid="knowledge-history"]').text()).toContain('History of Blueprint')
  })

  it('counts the project’s diagrams on the tab and gives an open diagram the whole screen', async () => {
    const summary = {
      id: 'd-1' as never,
      projectId: PROJECT,
      taskId: null,
      title: 'How connections work',
      question: 'How do connections work?',
      kinds: ['sequence' as const],
      walkthrough: true,
      commitHash: null,
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z'
    }
    vi.mocked(diagramsApi.fetchDiagrams).mockResolvedValue([summary])
    vi.mocked(diagramsApi.fetchDiagram).mockResolvedValue({
      ...summary,
      scenario: null,
      explanation: null,
      sheets: [{ title: 'Flow', kind: 'sequence', mermaid: 'sequenceDiagram\nA->>B: hi', links: {}, walkthrough: null }]
    })

    const page = await render('diagrams')
    expect(page.get('[data-testid="sub-nav-diagrams"] [data-testid="sub-nav-count"]').text()).toBe('1')
    expect(page.find('[data-testid="scope-trigger"]').exists()).toBe(true)

    await routerUnderTest!.push({ path: `/projects/${PROJECT}/diagrams`, query: { diagram: 'd-1' } })
    await settle()

    expect(page.find('[data-testid="scope-trigger"]').exists()).toBe(false)
    expect(page.find('[data-testid="sub-nav-diagrams"]').exists()).toBe(false)
  })
})
