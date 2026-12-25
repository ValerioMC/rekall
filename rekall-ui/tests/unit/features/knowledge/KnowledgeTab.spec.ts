import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import KnowledgeTab from '@/features/knowledge/components/KnowledgeTab.vue'
import * as entriesApi from '@/features/knowledge/api/entries.api'
import * as coverageApi from '@/features/knowledge/api/coverage.api'
import * as changesApi from '@/features/knowledge/api/changes.api'
import * as versionsApi from '@/features/knowledge/api/versions.api'
import * as sectionsApi from '@/features/project/api/project-sections.api'
import * as componentsApi from '@/features/project/api/project-components.api'
import { ApiError } from '@/api/client'
import { fetchTerminals, openTerminal } from '@/features/claude/api/terminal.api'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useKnowledgeSessions } from '@/features/knowledge/composables/useKnowledgeSessions'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { useConsoleStore } from '@/stores/console.store'
import { usePageVisitStore } from '@/stores/pageVisit.store'
import { useToastStore } from '@/stores/toast.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'
import type { KnowledgeAddress } from '@/features/knowledge/model/knowledge-address'
import { asTaskId } from '@/model/branded'
import { taskFixture } from '../../support/taskFixture'
import { component, entry, operations, page, pageRewrite, pageVersion, PROJECT } from './knowledge-fixtures'

vi.mock('@/features/knowledge/api/entries.api')
vi.mock('@/features/knowledge/api/coverage.api')
vi.mock('@/features/knowledge/api/changes.api')
vi.mock('@/features/knowledge/api/versions.api')
vi.mock('@/features/project/api/project-sections.api')
vi.mock('@/features/project/api/project-components.api')
vi.mock('@/features/claude/components/AsyncTerminalScreen', () => ({
  AsyncTerminalScreen: { props: ['terminalId'], template: '<div data-testid="discussion-terminal">{{ terminalId }}</div>' }
}))
vi.mock('@/features/claude/api/terminal.api', () => ({
  openTerminal: vi.fn(),
  fetchTerminals: vi.fn(),
  closeTerminal: vi.fn(),
  sendTerminalInput: vi.fn()
}))

const stubs = {
  AppMarkdownEditor: { props: ['modelValue', 'readonly'], template: '<div data-testid="markdown">{{ modelValue }}</div>' },
  ExportDialog: { props: ['project', 'initial'], template: '<div data-testid="export-dialog" :data-initial="JSON.stringify(initial)" />' },
  FolderPickerButton: true,
  TaskWidthMenu: true,
  ChatConversation: { props: ['session'], template: '<div data-testid="discussion-chat">{{ session.id }}</div>' },
  SessionDrawer: { props: ['terminal'], template: '<div data-testid="session-drawer">{{ terminal.id }}</div>' }
}

let pinia: Pinia
let wrapper: VueWrapper | null = null
let router: Router

interface Setup {
  readonly address?: KnowledgeAddress
  readonly repoFolder?: string | null
  readonly reviewSessionWrites?: boolean
}

async function render({ address = { view: 'first' }, repoFolder = '/work', reviewSessionWrites = false }: Setup = {}): Promise<VueWrapper> {
  const project = { id: PROJECT, title: 'Vega', anchor: 'project:vega', repoFolder, reviewSessionWrites } as unknown as Project
  useConsoleStore().projects = [project]
  await Promise.all([useProjectSectionsStore().load(PROJECT), useProjectComponentsStore().load(PROJECT)])
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<div />' } }] })
  wrapper = mount(KnowledgeTab, { props: { project, address }, global: { plugins: [pinia, router], stubs }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

async function pick(tab: VueWrapper, trigger: string, label: string): Promise<void> {
  await tab.get(`[data-testid="${trigger}"]`).trigger('click')
  await tab.findAll('[data-testid="popover-menu-item"]').find((item) => item.text().startsWith(label))!.trigger('click')
  await flushPromises()
}

const openedModes = (): unknown[] => vi.mocked(openTerminal).mock.calls.map(([, input]) => input.mode)

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  vi.mocked(sectionsApi.fetchProjectSections).mockResolvedValue([page('s-1', 'Monitoring'), page('s-2', 'Deployment', 1)])
  vi.mocked(sectionsApi.fetchSectionContexts).mockResolvedValue([operations])
  vi.mocked(componentsApi.fetchProjectComponents).mockResolvedValue([component('api'), component('ui', 1)])
  vi.mocked(entriesApi.fetchEntries).mockResolvedValue([entry('dashboard'), entry('rules')])
  vi.mocked(coverageApi.fetchCoverage).mockResolvedValue({ executed: 40, covered: 20, due: 20 })
  vi.mocked(versionsApi.fetchVersions).mockResolvedValue([pageVersion('v-1')])
  vi.mocked(openTerminal).mockResolvedValue({ id: 't-1', projectId: PROJECT, taskId: null, mode: 'CONSOLIDATE', kind: 'TERMINAL' } as unknown as Terminal)
  vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [], settled: [] })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('the Knowledge tab', () => {
  it('opens on the first page, with its entries, its version count and the project’s coverage', async () => {
    const tab = await render()

    expect(tab.get('[data-testid="section-heading"]').text()).toBe('Monitoring')
    expect(tab.get('[data-testid="entry-column"]').text()).toContain('dashboard')
    expect(tab.get('[data-testid="rail-entry-count"]').text()).toBe('2')
    expect(tab.get('[data-testid="history-count"]').text()).toBe('1')
    expect(tab.get('[data-testid="coverage-line"]').text()).toBe('20 of 40 tasks read')
  })

  it('offers the way back to the wrapup only when one of its links opened it', async () => {
    const taskId = asTaskId('VG-12')
    useConsoleStore().tasks = [taskFixture(taskId)]
    const tab = await render()
    expect(tab.find('[data-testid="wrapup-return"]').exists()).toBe(false)

    usePageVisitStore().arrived = { taskId, page: 'Monitoring', linkIndex: 0, scrollTop: 0 }
    await flushPromises()
    const back = vi.spyOn(router, 'back')
    await tab.get('[data-testid="wrapup-return-key"]').trigger('click')

    expect(tab.get('[data-testid="wrapup-return"]').text()).toContain('VG-12')
    expect(back).toHaveBeenCalledOnce()
  })

  it('marks the entry the address names beside its page', async () => {
    const pageId = page('s-1', '').id
    const tab = await render({
      address: { view: 'page', pageId, history: false, entryId: entry('rules').id }
    })

    const marked = tab.findAll('[aria-current="true"][data-testid^="entry-card-"]')
    expect(marked.map((card) => card.attributes('data-testid'))).toEqual([`entry-card-${entry('rules').id}`])

    await tab.get('[data-testid="entry-add"]').trigger('click')
    const form = tab.get('[data-testid="entry-form"]').element
    const reader = tab.get('[data-testid="section-page"]').element

    await tab.setProps({ address: { view: 'page', pageId, history: false, entryId: entry('dashboard').id } })

    expect(tab.get('[data-testid="entry-form"]').element).toBe(form)
    expect(tab.get('[data-testid="section-page"]').element).toBe(reader)
    expect(tab.get(`[data-testid="entry-card-${entry('dashboard').id}"]`).attributes('aria-current')).toBe('true')
  })

  it('uses the shared page widths for a component summary', async () => {
    const preferences = usePreferencesStore()
    preferences.taskWidth = 'narrow'
    const tab = await render({ address: { view: 'component', componentId: component('ui').id, history: false } })
    const summary = tab.get<HTMLElement>('[data-testid="component-summary-read"]')

    expect(summary.element.style.maxWidth).toBe('760px')

    preferences.taskWidth = 'full'
    await tab.vm.$nextTick()

    expect(summary.element.style.maxWidth).toBe('none')
  })

  it('shows what the address names: a component, the entries or a history', async () => {
    const shown = await render({ address: { view: 'component', componentId: component('ui').id, history: false } })
    expect(shown.get('[data-testid="component-heading"]').text()).toBe('ui')

    await shown.setProps({ address: { view: 'places' } })
    expect(shown.find('[data-testid="entry-ledger"]').exists()).toBe(true)

    await shown.setProps({ address: { view: 'page', pageId: page('s-1', '').id, history: true } })
    await flushPromises()
    expect(shown.get('[data-testid="knowledge-history"]').text()).toContain('History of Monitoring')
  })

  it.each([
    ['scan-tasks', 'HARVEST'],
    ['restructure', 'CONSOLIDATE']
  ])('opens a session on the project from %s', async (key, mode) => {
    const tab = await render()

    await tab.get(`[data-testid="${key}"]`).trigger('click')
    await flushPromises()

    expect(openTerminal).toHaveBeenCalledWith({ projectId: PROJECT }, expect.objectContaining({ mode }))
  })

  it('autoconfigures and scans the folder from the New menu', async () => {
    const tab = await render()

    await pick(tab, 'rail-new', 'Autoconfigure')
    await pick(tab, 'rail-new', 'Scan folder')

    expect(openedModes()).toEqual(['AUTOCONFIGURE', 'SCAN_COMPONENTS'])
  })

  it.each([
    [false, ['takes a contribution.', 'writing its components.']],
    [true, ['The pages it writes wait for your review.', 'The components it writes wait for your review.']]
  ])('announces what those sessions write, on a project that reviews it: %s', async (reviewSessionWrites, endings) => {
    const tab = await render({ reviewSessionWrites })

    await pick(tab, 'rail-new', 'Autoconfigure')
    await pick(tab, 'rail-new', 'Scan folder')

    const said = useToastStore().toasts.map((toast) => toast.message)
    expect(said).toHaveLength(2)
    said.forEach((message, index) => expect(message.endsWith(endings[index]!)).toBe(true))
  })

  it('offers no session without a project folder, and says why', async () => {
    const tab = await render({ repoFolder: null })

    expect(tab.get('[data-testid="scan-tasks"]').attributes('disabled')).toBeDefined()
    expect(tab.get('[data-testid="restructure"]').attributes('disabled')).toBeDefined()
    expect(tab.get('[data-testid="talk-key"]').attributes('disabled')).toBeDefined()
    expect(tab.get('[data-testid="talk-reason"]').text()).toBe('Set this project’s folder in Settings to open a session from it.')
  })

  it('offers to show a scan that is running instead of starting another', async () => {
    useTerminalStore().terminals = [{ id: 't-9', projectId: PROJECT, mode: 'HARVEST', live: true, kind: 'TERMINAL' } as unknown as Terminal]
    const tab = await render()

    expect(tab.find('[data-testid="scan-tasks"]').exists()).toBe(false)
    expect(tab.get('[data-testid="coverage-line"]').text()).toBe('Scanning, 20 of 40 tasks read')
    await tab.get('[data-testid="show-scan-session"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.query.session).toBe('t-9')
    expect(tab.get('[data-testid="session-drawer"]').text()).toBe('t-9')
  })

  it('shows the session it opens in the sheet over the tab, never on Diagrams', async () => {
    const opened = { id: 't-4', projectId: PROJECT, taskId: null, mode: 'CONSOLIDATE', live: true, kind: 'TERMINAL' } as unknown as Terminal
    vi.mocked(openTerminal).mockResolvedValue(opened)
    const tab = await render()

    await tab.get('[data-testid="restructure"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe(`/projects/${PROJECT}/knowledge?session=t-4`)
    expect(tab.get('[data-testid="session-drawer"]').text()).toBe('t-4')
  })

  it('will not scan once every worked task is read', async () => {
    vi.mocked(coverageApi.fetchCoverage).mockResolvedValue({ executed: 40, covered: 40, due: 0 })
    const tab = await render()

    expect(tab.get('[data-testid="coverage-line"]').text()).toBe('All 40 worked tasks read')
    expect(tab.get('[data-testid="scan-tasks"]').attributes('disabled')).toBeDefined()
  })

  it.each([
    [{ executed: 1, covered: 0, due: 1 }, '0 of 1 task read'],
    [{ executed: 1, covered: 1, due: 0 }, 'The one worked task is read']
  ])('counts a single worked task in the singular', async (coverage, line) => {
    vi.mocked(coverageApi.fetchCoverage).mockResolvedValue(coverage)
    const tab = await render()

    expect(tab.get('[data-testid="coverage-line"]').text()).toBe(line)
  })

  it('invites a scan when the project has no page', async () => {
    vi.mocked(sectionsApi.fetchProjectSections).mockResolvedValue([])
    vi.mocked(coverageApi.fetchCoverage).mockResolvedValue({ executed: 40, covered: 0, due: 40 })
    const tab = await render()

    expect(tab.get('[data-testid="knowledge-first-run"]').text()).toContain('Vega has 40 worked tasks and no knowledge yet')
    await tab.get('[data-testid="first-run-scan"]').trigger('click')
    await flushPromises()

    expect(openedModes()).toEqual(['HARVEST'])
  })

  it('creates a page from the New menu and opens it', async () => {
    vi.mocked(sectionsApi.createProjectSection).mockResolvedValue(page('s-3', 'Glossary', 2, ''))
    const tab = await render()

    await pick(tab, 'rail-new', 'New page')
    await tab.get('[data-testid="rail-context-page-title-a-1"]').setValue('Glossary')
    await tab.get('[data-testid="rail-context-page-form-a-1"]').trigger('submit')
    await flushPromises()

    expect(sectionsApi.createProjectSection).toHaveBeenCalledWith(PROJECT, { title: 'Glossary', bodyMarkdown: '', contextId: 'a-1' })
    expect(router.currentRoute.value.path).toBe('/projects/p-1/knowledge/page/s-3')
  })

  it('imports a markdown file as a page', async () => {
    vi.mocked(sectionsApi.createProjectSection).mockResolvedValue(page('s-3', 'Runbook', 2))
    const tab = await render()
    const input = tab.get('[data-testid="section-file"]')
    const file = { name: 'runbook.md', text: async () => '# Runbook\nSteps.' }
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })

    await pick(tab, 'rail-new', 'Import a markdown file')
    await input.trigger('change')
    await flushPromises()

    expect(sectionsApi.createProjectSection).toHaveBeenCalledWith(PROJECT, { title: 'Runbook', bodyMarkdown: '# Runbook\nSteps.' })
  })

  it('says how many entries go with a deleted page', async () => {
    vi.mocked(sectionsApi.deleteProjectSection).mockResolvedValue()
    const tab = await render()

    await pick(tab, 'section-menu', 'Delete page')
    expect(tab.get('[data-testid="confirm-bar"]').text()).toContain('Its 2 Where to find it entries go with it.')
    expect(sectionsApi.deleteProjectSection).not.toHaveBeenCalled()
    await tab.get('[data-testid="confirm-delete"]').trigger('click')
    await flushPromises()

    expect(sectionsApi.deleteProjectSection).toHaveBeenCalledWith('s-1')
    expect(router.currentRoute.value.path).toBe('/projects/p-1/knowledge')
  })

  it('moves a page down in its area and exports it from its menu', async () => {
    vi.mocked(sectionsApi.arrangeProjectSections).mockResolvedValue({ contexts: [operations], sections: [] })
    const tab = await render()

    await pick(tab, 'section-menu', 'Export')
    expect(JSON.parse(tab.get('[data-testid="export-dialog"]').attributes('data-initial') ?? '')).toEqual({ blueprint: false, sectionIds: ['s-1'], componentIds: [] })
    await pick(tab, 'section-menu', 'Move down')

    expect(sectionsApi.arrangeProjectSections).toHaveBeenCalledWith(PROJECT, [{ contextId: 'a-1', sectionIds: ['s-2', 's-1'] }])
  })

  it('adds a component by hand and opens it', async () => {
    vi.mocked(componentsApi.createProjectComponent).mockResolvedValue(component('billing', 2))
    const tab = await render()

    await tab.get('[data-testid="rail-switch-components"]').trigger('click')
    await tab.get('[data-testid="rail-add-component"]').trigger('click')
    await tab.get('[data-testid="new-component-folder"]').setValue('/work/billing/')
    await tab.get('[data-testid="component-composer"]').trigger('submit')
    await flushPromises()

    expect(componentsApi.createProjectComponent).toHaveBeenCalledWith(PROJECT, { folder: '/work/billing/', name: 'billing', summary: '' })
    expect(router.currentRoute.value.path).toBe('/projects/p-1/knowledge/component/billing')
  })

  it('switches the rail between Pages and Components without stacking them, and follows the opened record', async () => {
    const tab = await render()

    expect(tab.get('[data-testid="rail-switch-pages"]').attributes('aria-pressed')).toBe('true')
    expect(tab.get('[data-testid="rail-pages-count"]').text()).toBe('2')
    expect(tab.get('[data-testid="rail-components-count"]').text()).toBe('2')
    expect(tab.find('[data-testid="project-section-rail"]').exists()).toBe(true)
    expect(tab.find('[data-testid="project-component-rail"]').exists()).toBe(false)

    await tab.get('[data-testid="rail-switch-components"]').trigger('click')
    expect(tab.get('[data-testid="rail-switch-components"]').attributes('aria-pressed')).toBe('true')
    expect(tab.find('[data-testid="project-section-rail"]').exists()).toBe(false)
    expect(tab.find('[data-testid="project-component-rail"]').exists()).toBe(true)
    expect(tab.get('[data-testid="section-heading"]').text()).toBe('Monitoring')

    await tab.setProps({ address: { view: 'component', componentId: component('ui').id, history: false } })
    expect(tab.get('[data-testid="rail-switch-components"]').attributes('aria-pressed')).toBe('true')

    await tab.setProps({ address: { view: 'page', pageId: page('s-2', 'Deployment').id, history: false } })
    expect(tab.get('[data-testid="rail-switch-pages"]').attributes('aria-pressed')).toBe('true')
    expect(tab.find('[data-testid="project-section-rail"]').exists()).toBe(true)
  })

  it('opens the rail directly on Components when arriving at a component address', async () => {
    const tab = await render({ address: { view: 'component', componentId: component('ui').id, history: false } })

    expect(tab.get('[data-testid="rail-switch-components"]').attributes('aria-pressed')).toBe('true')
    expect(tab.find('[data-testid="project-component-rail"]').exists()).toBe(true)
    expect(tab.find('[data-testid="project-section-rail"]').exists()).toBe(false)
  })

  it('switches back to Pages when New page is triggered from the first-run screen', async () => {
    vi.mocked(sectionsApi.fetchProjectSections).mockResolvedValue([])
    vi.mocked(sectionsApi.fetchSectionContexts).mockResolvedValue([])
    const tab = await render()

    await tab.get('[data-testid="rail-switch-components"]').trigger('click')
    expect(tab.find('[data-testid="project-component-rail"]').exists()).toBe(true)

    await tab.get('[data-testid="first-run-new"]').trigger('click')
    await flushPromises()

    expect(tab.get('[data-testid="rail-switch-pages"]').attributes('aria-pressed')).toBe('true')
    expect(tab.find('[data-testid="rail-new-form"]').exists()).toBe(true)
  })

  it('keeps collapsed areas intact when toggling the rail switch to Components and back', async () => {
    const tab = await render()

    await tab.get('[data-testid="rail-context-toggle-a-1"]').trigger('click')
    expect(tab.get('[data-testid="rail-context-toggle-a-1"]').attributes('aria-expanded')).toBe('false')

    await tab.get('[data-testid="rail-switch-components"]').trigger('click')
    await tab.get('[data-testid="rail-switch-pages"]').trigger('click')

    expect(tab.get('[data-testid="rail-context-toggle-a-1"]').attributes('aria-expanded')).toBe('false')
  })

  it('moves and deletes a component from its menu, asking first', async () => {
    vi.mocked(componentsApi.reorderProjectComponents).mockResolvedValue([component('ui', 0), component('api', 1)])
    vi.mocked(componentsApi.deleteProjectComponent).mockResolvedValue()
    const tab = await render({ address: { view: 'component', componentId: component('api').id, history: false } })

    await pick(tab, 'component-menu', 'Move down')
    expect(componentsApi.reorderProjectComponents).toHaveBeenCalledWith(PROJECT, ['ui', 'api'])

    await pick(tab, 'component-menu', 'Delete component')
    expect(tab.get('[data-testid="confirm-bar"]').text()).toContain('The folder on disk is not touched.')
    expect(componentsApi.deleteProjectComponent).not.toHaveBeenCalled()
    await tab.get('[data-testid="confirm-delete"]').trigger('click')
    await flushPromises()

    expect(componentsApi.deleteProjectComponent).toHaveBeenCalledWith('api')
  })

  it('counts the waiting changes, marks the page one touches and says so on it', async () => {
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [pageRewrite('c-1', 'Monitoring')], settled: [] })
    const tab = await render()

    expect(tab.get('[data-testid="rail-change-count"]').text()).toBe('1')
    expect(tab.get('[data-testid="rail-section-s-1"]').find('[data-testid="rail-section-changed"]').exists()).toBe(true)
    expect(tab.get('[data-testid="rail-section-s-2"]').find('[data-testid="rail-section-changed"]').exists()).toBe(false)
    expect(tab.get('[data-testid="page-change-notice"]').text()).toContain('task:VG-30 proposes to rewrite this page.')
    expect(tab.get('[data-testid="notice-review"]').attributes('href')).toBe('/projects/p-1/knowledge/changes/c-1')
  })

  it('settles the count when a change arrives while the tab is open, never on opening it', async () => {
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [pageRewrite('c-1', 'Monitoring')], settled: [] })
    const tab = await render()
    const count = () => tab.get('[data-testid="rail-change-count"]')
    expect(count().classes()).not.toContain('count-settle')

    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [pageRewrite('c-1', 'Monitoring'), pageRewrite('c-2', 'Deployment')], settled: [] })
    await useKnowledgeChangesStore().refresh(PROJECT)
    await flushPromises()

    expect(count().text()).toBe('2')
    expect(count().classes()).toContain('count-settle')
  })

  it('claims the amber only while one of its own keys asks to be pressed', async () => {
    const tab = await render()
    expect(tab.emitted('amber')?.at(-1)).toEqual([false])

    await tab.get('[data-testid="entry-add"]').trigger('click')
    expect(tab.emitted('amber')?.at(-1)).toEqual([true])

    await tab.setProps({ address: { view: 'changes', changeId: null } })
    await flushPromises()

    expect(tab.find('[data-testid="knowledge-changes"]').exists()).toBe(true)
    expect(tab.emitted('amber')?.at(-1)).toEqual([true])
  })
})

describe('knowledge_page_discussion in the Knowledge tab', () => {
  const discussion = { kind: 'page', id: 's-1' } as const
  const live = (over: Partial<Terminal> = {}): Terminal =>
    ({
      id: 't-5',
      projectId: PROJECT,
      taskId: null,
      mode: 'DISCUSS_PAGE',
      discussion,
      provider: 'CLAUDE',
      kind: 'CHAT',
      live: true,
      startedAt: '2026-11-20T10:10:00Z',
      anchors: 'project:vega',
      ...over
    }) as unknown as Terminal
  const pageAddress = (): KnowledgeAddress => ({ view: 'page', pageId: page('s-1', '').id, history: false })

  it('starts a saved page discussion from its header and shows it beside the page', async () => {
    vi.mocked(openTerminal).mockResolvedValue(live())
    const tab = await render({ address: pageAddress() })

    await tab.get('[data-testid="section-pane"] [data-testid="discuss-key"]').trigger('click')
    await flushPromises()

    expect(openTerminal).toHaveBeenCalledWith(
      { projectId: PROJECT },
      expect.objectContaining({ mode: 'DISCUSS_PAGE', discussion: { kind: 'page', id: 's-1' } })
    )
    expect(router.currentRoute.value.fullPath).toBe(`/projects/${PROJECT}/knowledge/page/s-1?session=t-5`)
    expect(tab.get('[data-testid="discussion-chat"]').text()).toBe('t-5')
    expect(tab.get('[data-testid="discussion-subject"]').text()).toBe('MonitoringSaved page · Operations')
    expect(tab.find('[data-testid="session-drawer"]').exists()).toBe(false)
  })

  it('shows a terminal discussion in the same pane', async () => {
    vi.mocked(openTerminal).mockResolvedValue(live({ kind: 'TERMINAL' }))
    const tab = await render({ address: pageAddress() })

    await tab.get('[data-testid="section-pane"] [data-testid="discuss-key"]').trigger('click')
    await flushPromises()

    expect(tab.get('[data-testid="discussion-terminal"]').text()).toBe('t-5')
  })

  it('offers no discussion without a project folder, and says why', async () => {
    const tab = await render({ address: pageAddress(), repoFolder: null })
    const key = tab.get('[data-testid="section-pane"] [data-testid="discuss-key"]')

    expect(key.attributes('disabled')).toBeDefined()
    expect(key.element.parentElement?.getAttribute('title')).toContain("Set this project's folder")
    expect(openTerminal).not.toHaveBeenCalled()
  })

  it('does not launch while the typed page cannot be saved', async () => {
    vi.mocked(sectionsApi.updateProjectSection).mockRejectedValue(new Error('Another page has that title.'))
    const tab = await render({ address: pageAddress() })

    await tab.get('[data-testid="section-mode-write"]').trigger('click')
    await tab.get('[data-testid="section-title"]').setValue('Deployment')
    await tab.get('[data-testid="section-pane"] [data-testid="discuss-key"]').trigger('click')
    await flushPromises()

    expect(sectionsApi.updateProjectSection).toHaveBeenCalled()
    expect(openTerminal).not.toHaveBeenCalled()
  })

  it('launches once the typed page has been saved', async () => {
    vi.mocked(sectionsApi.updateProjectSection).mockResolvedValue(page('s-1', 'Observability'))
    vi.mocked(openTerminal).mockResolvedValue(live())
    const tab = await render({ address: pageAddress() })

    await tab.get('[data-testid="section-mode-write"]').trigger('click')
    await tab.get('[data-testid="section-title"]').setValue('Observability')
    await tab.get('[data-testid="section-pane"] [data-testid="discuss-key"]').trigger('click')
    await flushPromises()

    const [saved] = vi.mocked(sectionsApi.updateProjectSection).mock.invocationCallOrder
    const [launched] = vi.mocked(openTerminal).mock.invocationCallOrder
    expect(saved).toBeLessThan(launched ?? 0)
    expect(openTerminal).toHaveBeenCalledTimes(1)
  })

  it('says Show discussion on the page already being discussed, and shows it without launching again', async () => {
    useTerminalStore().upsert(live())
    const tab = await render({ address: pageAddress() })
    const key = tab.get('[data-testid="section-pane"] [data-testid="discuss-key"]')

    expect(key.text()).toBe('Show discussion')
    await key.trigger('click')
    await flushPromises()

    expect(openTerminal).not.toHaveBeenCalled()
    expect(router.currentRoute.value.query.session).toBe('t-5')
    expect(tab.find('[data-testid="knowledge-discussion"]').exists()).toBe(true)
  })

  it('hides the discussion and keeps the session running', async () => {
    useTerminalStore().upsert(live())
    const tab = await render({ address: pageAddress() })
    await router.push({ query: { session: 't-5' } })
    await flushPromises()

    await tab.get('[data-testid="discussion-hide"]').trigger('click')
    await flushPromises()

    expect(tab.find('[data-testid="knowledge-discussion"]').exists()).toBe(false)
    expect(useTerminalStore().terminals.map((session) => session.id)).toEqual(['t-5'])
  })

  it('keeps its title, its way back and Alt+Esc in the frame it shares with other discussions', async () => {
    useTerminalStore().upsert(live())
    const tab = await render({ address: pageAddress() })
    await router.push({ query: { session: 't-5' } })
    await flushPromises()
    const pane = tab.get('[data-testid="knowledge-discussion"]')

    expect(pane.attributes('aria-label')).toBe('Page discussion')
    expect(pane.get('[data-testid="discussion-back"]').text()).toBe('Back to page')
    await pane.trigger('keydown', { key: 'Escape', altKey: true })
    await flushPromises()

    expect(tab.find('[data-testid="knowledge-discussion"]').exists()).toBe(false)
  })

  it('starts a discussion on the open waiting proposal, by its own id', async () => {
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [pageRewrite('c-1', 'Monitoring')], settled: [] })
    vi.mocked(openTerminal).mockResolvedValue(live({ discussion: { kind: 'change', id: 'c-1' } } as Partial<Terminal>))
    const tab = await render({ address: { view: 'changes', changeId: null } })

    await tab.get('[data-testid="change-c-1"] [data-testid="discuss-key"]').trigger('click')
    await flushPromises()

    expect(openTerminal).toHaveBeenCalledWith(
      { projectId: PROJECT },
      expect.objectContaining({ mode: 'DISCUSS_PAGE', discussion: { kind: 'change', id: 'c-1' } })
    )
    expect(router.currentRoute.value.fullPath).toBe(`/projects/${PROJECT}/knowledge/changes/c-1?session=t-5`)
    expect(tab.get('[data-testid="discussion-subject"]').text()).toBe('MonitoringWaiting proposal · Rewrite page · Operations')
  })

  it('leads from a saved page discussion to the rewrite it produced, and keeps leading after the stream refreshes', async () => {
    useTerminalStore().upsert(live())
    const tab = await render({ address: pageAddress() })
    await router.push({ query: { session: 't-5' } })
    await flushPromises()
    expect(tab.find('[data-testid="discussion-submitted"]').exists()).toBe(false)

    vi.mocked(changesApi.fetchChanges).mockResolvedValue({
      pending: [pageRewrite('c-7', 'Monitoring', { updatedAt: '2026-11-20T10:30:00Z' })],
      settled: []
    })
    await useKnowledgeChangesStore().refresh(PROJECT)
    await flushPromises()
    await useKnowledgeChangesStore().refresh(PROJECT)
    await flushPromises()

    expect(tab.get('[data-testid="discussion-review"]').attributes('href')).toBe(`/projects/${PROJECT}/knowledge/changes/c-7`)
  })

  it('says nothing of a review before the session produced anything', async () => {
    vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending: [pageRewrite('c-1', 'Monitoring')], settled: [] })
    useTerminalStore().upsert(live({ discussion: { kind: 'change', id: 'c-1' } } as Partial<Terminal>))
    const tab = await render({ address: { view: 'changes', changeId: null } })
    await router.push({ query: { session: 't-5' } })
    await flushPromises()

    expect(tab.find('[data-testid="knowledge-discussion"]').exists()).toBe(true)
    expect(tab.find('[data-testid="discussion-submitted"]').exists()).toBe(false)
  })

  it('sends the request to submit to the session when the developer presses Submit revision', async () => {
    useTerminalStore().upsert(live())
    const sendMessage = vi.spyOn(useTerminalStore(), 'sendCommand').mockResolvedValue()
    const tab = await render({ address: pageAddress() })
    await router.push({ query: { session: 't-5' } })
    await flushPromises()

    await tab.get('[data-testid="discussion-submit"]').trigger('click')

    expect(sendMessage).toHaveBeenCalledWith('t-5', 'Submit the revision for review.')
  })
})

describe('talking about the whole knowledge base from the Knowledge tab', () => {
  const session = (over: Partial<Terminal> = {}): Terminal =>
    ({ id: 't-7', projectId: PROJECT, taskId: null, mode: 'DISCUSS_KNOWLEDGE', provider: 'CLAUDE', kind: 'CHAT', live: true, startedAt: '', ...over }) as unknown as Terminal
  const talkKey = (tab: VueWrapper) => tab.get('[data-testid="knowledge-rail"] [data-testid="talk-key"]')

  it('opens a chat about the project’s knowledge, and leaves the page it is on', async () => {
    vi.mocked(openTerminal).mockResolvedValue(session())
    const tab = await render()

    await talkKey(tab).trigger('click')
    await flushPromises()

    expect(openTerminal).toHaveBeenCalledWith({ projectId: PROJECT }, expect.objectContaining({ kind: 'CHAT', mode: 'DISCUSS_KNOWLEDGE' }))
    expect(useTalkStore().subject).toEqual({ kind: 'knowledge', projectId: PROJECT })
    expect(router.currentRoute.value.query.session).toBeUndefined()
    expect(talkKey(tab).attributes('aria-pressed')).toBe('true')
  })

  it('brings a folded panel back without another session', async () => {
    useTerminalStore().upsert(session())
    const talk = useTalkStore()
    talk.open({ kind: 'knowledge', projectId: PROJECT })
    talk.fold()
    const tab = await render()

    await talkKey(tab).trigger('click')

    expect(talk.folded).toBe(false)
    expect(openTerminal).not.toHaveBeenCalled()
  })

  it('is off until the project has a page', async () => {
    vi.mocked(sectionsApi.fetchProjectSections).mockResolvedValue([])
    const tab = await render()

    expect(talkKey(tab).attributes('disabled')).toBeDefined()
    expect(tab.get('[data-testid="talk-reason"]').text()).toBe('Talk and Restructure need at least one page.')
  })

  it('is off while another session is open on the project', async () => {
    useTerminalStore().upsert(session({ mode: 'CONSOLIDATE' }))
    const tab = await render()

    expect(talkKey(tab).attributes('disabled')).toBeDefined()
    expect(tab.get('[data-testid="talk-reason"]').text()).toBe('Another session is open on this project. Close it to talk.')
  })

  it('never shows its session beside a page, and takes the amber from Discuss while it is open', async () => {
    useTerminalStore().upsert(session())
    const tab = await render()
    const discuss = () => tab.get('[data-testid="section-pane"] [data-testid="discuss-key"]')
    expect(discuss().text()).toBe('Discuss')
    expect(discuss().classes()).toContain('key-gold')

    await talkKey(tab).trigger('click')
    await flushPromises()

    expect(tab.find('[data-testid="knowledge-discussion"]').exists()).toBe(false)
    expect(discuss().classes()).not.toContain('key-gold')
  })
})

describe('starting other work on the project while its knowledge is talked about', () => {
  const talking = { id: 't-7', projectId: PROJECT, taskId: null, mode: 'DISCUSS_KNOWLEDGE', provider: 'CLAUDE', kind: 'CHAT', live: true, startedAt: '' } as unknown as Terminal

  it.each(['scan-tasks', 'restructure', 'discuss-key'])('asks what to do with the talk when %s is pressed', async (key) => {
    const terminals = useTerminalStore()
    terminals.upsert(talking)
    vi.mocked(openTerminal).mockRejectedValue(new ApiError(409, 'A knowledge discussion cannot share this project’s session.', 'test'))
    vi.mocked(fetchTerminals).mockResolvedValue([talking])
    const tab = await render()

    await tab.get(`[data-testid="${key}"]`).trigger('click')
    await flushPromises()

    expect(terminals.launchConflict?.session.id).toBe('t-7')
  })

  it('asks the same when the blueprint is generated', async () => {
    const terminals = useTerminalStore()
    vi.mocked(openTerminal).mockRejectedValue(new ApiError(409, 'A knowledge discussion cannot share this project’s session.', 'test'))
    vi.mocked(fetchTerminals).mockResolvedValue([talking])
    const project = { id: PROJECT, title: 'Vega', repoFolder: '/work' } as unknown as Project

    void useKnowledgeSessions(() => project).generateBlueprint()
    await flushPromises()

    expect(terminals.launchConflict?.session.id).toBe('t-7')
  })
})
