import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { reactive } from 'vue'
import ProjectDiagramsTab from '@/features/project/components/ProjectDiagramsTab.vue'
import { useDiagramStore } from '@/features/diagram/store/diagram.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useConsoleStore } from '@/stores/console.store'
import * as diagramsApi from '@/features/diagram/api/diagrams.api'
import * as terminalApi from '@/features/claude/api/terminal.api'
import type { Project } from '@/features/catalog/model/catalog'
import type { Diagram, DiagramDriftSummary, DiagramSummary } from '@/features/diagram/model/diagram'
import type { CompanyId, DiagramId, ProjectId, TerminalId } from '@/model/branded'
import { CHAT_ID, chatSession } from '../chat/support'
import { installStorage } from '../../support/memoryStorage'

const route = reactive<{ query: Record<string, string | undefined> }>({ query: {} })
const push = vi.fn((location: { name?: string; query?: Record<string, string | undefined> }) => {
  if (location.query !== undefined) route.query = { ...location.query }
  return Promise.resolve()
})
const replace = vi.fn((location: { query?: Record<string, string | undefined> }) => {
  if (location.query !== undefined) route.query = { ...location.query }
  return Promise.resolve()
})

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ currentRoute: { value: { name: 'project-detail' } }, push, replace })
}))

vi.mock('@/features/diagram/composables/useDiagramStream', () => ({ useDiagramStream: vi.fn() }))
vi.mock('@/features/diagram/api/diagrams.api', () => ({
  fetchDiagrams: vi.fn(async () => []),
  fetchDiagram: vi.fn(),
  createDiagram: vi.fn(),
  deleteDiagram: vi.fn(),
  fetchDiagramDrift: vi.fn(async (id: string) => ({
    diagramId: id,
    status: 'FRESH',
    commitHash: 'c8bce30',
    currentHead: 'c8bce30',
    canRelinkLines: false,
    driftedLinks: []
  })),
  fetchDiagramDriftSummaries: vi.fn(async () => []),
  relinkDiagram: vi.fn()
}))
vi.mock('@/features/claude/api/terminal.api', () => ({
  fetchTerminals: vi.fn(async () => []),
  openTerminal: vi.fn(),
  closeTerminal: vi.fn()
}))

const VEGA = 'p-vega' as ProjectId
const ORION = 'p-orion' as ProjectId
const D1 = 'd-1' as DiagramId
const D2 = 'd-2' as DiagramId

const vega: Project = {
  id: VEGA,
  companyId: 'c-1' as CompanyId,
  companyName: 'VFORGE',
  title: 'Rekall vR',
  label: 'rekall-vrust',
  anchor: 'project:rekall-vrust',
  status: 'ACTIVE',
  repoFolder: '/tmp/rekall-rust',
  icon: null,
  iconImageVersion: 0
} as unknown as Project

const orion: Project = {
  ...vega,
  id: ORION,
  title: 'Orion',
  label: 'orion',
  anchor: 'project:orion'
} as unknown as Project

const summaryOf = (id: DiagramId, projectId: ProjectId, title: string): DiagramSummary => ({
  id,
  projectId,
  taskId: null,
  title,
  question: 'How do connections work?',
  kinds: ['sequence'],
  walkthrough: true,
  commitHash: 'c8bce30',
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z'
})

const fullDiagram = (summary: DiagramSummary): Diagram => ({
  ...summary,
  scenario: null,
  explanation: null,
  sheets: [{ title: 'Connections', kind: 'sequence', mermaid: 'sequenceDiagram\nA->>B: bind', links: {}, walkthrough: null }]
})

let wrapper: VueWrapper | null = null

function mountTab(stubs: Record<string, unknown> = {}): VueWrapper {
  wrapper = mount(ProjectDiagramsTab, {
    attachTo: document.body,
    props: { project: vega },
    global: {
      stubs: {
        SessionDrawer: true,
        DiagramViewer: {
          props: ['diagram', 'backLabel'],
          emits: ['back', 'reconcile', 'relink'],
          template:
            '<div data-testid="stub-viewer" :data-back-label="backLabel"><button data-testid="viewer-back" @click="$emit(\'back\')">{{ backLabel }}</button></div>'
        },
        ...stubs
      }
    }
  })
  return wrapper
}

describe('ProjectDiagramsTab', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    installStorage()
    vi.clearAllMocks()
    route.query = {}
    const console_ = useConsoleStore()
    console_.projects = [vega, orion]
    console_.tasks = []
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
  })

  it('lists only this project’s diagrams with their drift chips and header actions', async () => {
    const s1 = summaryOf(D1, VEGA, 'How connections work')
    const s2 = summaryOf(D2, ORION, 'Orion jobs')
    const drift: DiagramDriftSummary = { diagramId: D1, status: 'DRIFTED', driftedCount: 2, canRelinkLines: true }
    vi.mocked(diagramsApi.fetchDiagrams).mockResolvedValue([s1, s2])
    vi.mocked(diagramsApi.fetchDiagramDriftSummaries).mockResolvedValue([drift])

    const tab = mountTab()
    await flushPromises()

    expect(diagramsApi.fetchDiagramDriftSummaries).toHaveBeenCalledWith(VEGA)
    const cards = tab.findAll('[data-testid="diagram-card"]')
    expect(cards).toHaveLength(1)
    expect(cards[0]!.text()).toContain('How connections work')
    expect(cards[0]!.find('[data-testid="drift-chip"]').text()).toContain('Lines shifted')
    expect(tab.find('[data-testid="project-diagram-import"]').exists()).toBe(true)
    expect(tab.find('[data-testid="project-diagram-generate"]').exists()).toBe(true)
    expect(tab.find('[data-testid="project-diagram-explain"]').exists()).toBe(true)
  })

  it('offers Import, Generate and Explain code in the empty state too', async () => {
    vi.mocked(diagramsApi.fetchDiagrams).mockResolvedValue([])

    const tab = mountTab()
    await flushPromises()

    expect(tab.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(tab.find('[data-testid="project-diagram-import"]').exists()).toBe(true)
    expect(tab.find('[data-testid="project-diagram-generate"]').exists()).toBe(true)
    expect(tab.find('[data-testid="project-diagram-explain"]').exists()).toBe(true)
  })

  it('pre-fills Explain code with this project and tracks the running session', async () => {
    vi.mocked(diagramsApi.fetchDiagrams).mockResolvedValue([])
    vi.mocked(terminalApi.openTerminal).mockResolvedValue({
      id: 'term-42' as TerminalId,
      projectId: VEGA,
      taskId: null,
      kind: 'TERMINAL',
      live: true
    } as never)

    const tab = mountTab()
    await flushPromises()

    await tab.get('[data-testid="project-diagram-explain"]').trigger('click')
    await flushPromises()

    const dialog = tab.get('[data-testid="explain-code-dialog"]')
    expect(dialog.get('[data-testid="explain-preview"]').text()).toContain('project:rekall-vrust')

    await dialog.get('[data-testid="explain-request"]').setValue('how connections work')
    await dialog.get('[data-testid="explain-submit"]').trigger('click')
    await flushPromises()

    expect(terminalApi.openTerminal).toHaveBeenCalledWith(
      { projectId: VEGA },
      expect.objectContaining({ mode: 'EXPLAIN', request: 'how connections work' })
    )
    expect(tab.find('[data-testid="generation-card"]').text()).toContain('how connections work')
  })

  it('shows only this project’s pending sessions and lets the reader watch or dismiss them', async () => {
    vi.mocked(diagramsApi.fetchDiagrams).mockResolvedValue([])
    const liveChat = chatSession({ taskId: null, projectId: VEGA })
    vi.mocked(terminalApi.fetchTerminals).mockResolvedValue([liveChat])
    useTerminalStore().upsert(liveChat)
    const store = useDiagramStore()
    store.pending = [
      {
        reconciles: D1,
        key: 1,
        projectId: VEGA,
        taskId: null,
        request: 'How connections work',
        kinds: ['sequence'],
        walkthrough: true,
        terminalId: CHAT_ID,
        startedAt: Date.now()
      },
      {
        reconciles: null,
        key: 2,
        projectId: ORION,
        taskId: null,
        request: 'Other project diagram',
        kinds: ['flowchart'],
        walkthrough: false,
        terminalId: 'term-other' as TerminalId,
        startedAt: Date.now()
      }
    ]

    const tab = mountTab()
    await flushPromises()

    const cards = tab.findAll('[data-testid="generation-card"]')
    expect(cards).toHaveLength(1)
    expect(cards[0]!.text()).toContain('Being reconciled')

    await cards[0]!.get('[data-testid="generation-watch"]').trigger('click')
    await flushPromises()
    expect([useConsoleStore().paneFocus, useChatStore().activeChatId]).toEqual(['chat', CHAT_ID])

    await cards[0]!.get('[data-testid="generation-dismiss"]').trigger('click')
    expect(tab.findAll('[data-testid="generation-card"]')).toHaveLength(0)
  })

  it('opens a diagram in place with ?diagram=, names the back button after the project and restores focus on return', async () => {
    const s1 = summaryOf(D1, VEGA, 'How connections work')
    vi.mocked(diagramsApi.fetchDiagrams).mockResolvedValue([s1])
    vi.mocked(diagramsApi.fetchDiagram).mockResolvedValue(fullDiagram(s1))

    const tab = mountTab()
    await flushPromises()

    await tab.get('[data-testid="diagram-card"]').trigger('click')
    await flushPromises()

    expect(push).toHaveBeenCalledWith({ query: { diagram: D1 } })
    expect(useDiagramStore().selectedId).toBe(D1)
    expect(tab.get('[data-testid="stub-viewer"]').attributes('data-back-label')).toBe('Rekall vR · Diagrams')

    await tab.get('[data-testid="viewer-back"]').trigger('click')
    await flushPromises()

    expect(useDiagramStore().selectedId).toBeNull()
    expect(document.activeElement).toBe(tab.get('[data-testid="diagram-card"]').element)
  })
})
