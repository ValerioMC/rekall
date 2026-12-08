import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, reactive } from 'vue'
import DiagramsPage from '@/features/diagram/components/DiagramsPage.vue'
import { useChatStore } from '@/features/chat/store/chat.store'
import { useDiagramStore } from '@/features/diagram/store/diagram.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useConsoleStore } from '@/stores/console.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { Diagram, DiagramSummary } from '@/features/diagram/model/diagram'
import type { CompanyId, DiagramId, ProjectId, TerminalId } from '@/model/branded'
import { CHAT_ID, chatSession } from '../chat/support'
import { installStorage } from '../../support/memoryStorage'

const route = reactive<{ query: Record<string, string | undefined> }>({ query: {} })
const push = vi.fn((location: { query?: Record<string, string | undefined> }) => {
  route.query = { ...(location.query ?? {}) }
  return Promise.resolve()
})
const replace = vi.fn((location: { query?: Record<string, string | undefined> }) => {
  route.query = { ...(location.query ?? {}) }
  return Promise.resolve()
})

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ currentRoute: { value: { name: 'diagrams' } }, push, replace })
}))

vi.mock('@/features/diagram/composables/useDiagramStream', () => ({ useDiagramStream: vi.fn() }))
vi.mock('@/features/diagram/api/diagrams.api', () => ({
  fetchDiagrams: vi.fn(async () => []),
  fetchDiagram: vi.fn(),
  generateDiagram: vi.fn(),
  importDiagram: vi.fn(),
  deleteDiagram: vi.fn(),
  fetchDiagramDrift: vi.fn(async (id: string) => ({ diagramId: id, status: 'FRESH', commitHash: null, currentHead: null, canRelinkLines: false, driftedLinks: [] })),
  fetchDiagramDriftSummaries: vi.fn(async () => []),
  relinkDiagram: vi.fn()
}))

const Gallery = defineComponent({
  emits: ['watch'],
  setup: (_, { emit }) => () =>
    h('button', { 'data-testid': 'watch', onClick: () => emit('watch', { terminalId: 'chat-1' as TerminalId }) })
})

async function watchGeneration(): Promise<void> {
  const page = mount(DiagramsPage, {
    global: { stubs: { DiagramGallery: Gallery, AppCatalogHeader: true, LibrarySubNav: true, SessionDrawer: true } }
  })
  await page.get('[data-testid=watch]').trigger('click')
  await flushPromises()
}

describe('watching a generation on the Diagrams screen', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    installStorage()
    route.query = {}
    push.mockClear()
    replace.mockClear()
  })

  it('shows a chat full-size', async () => {
    useTerminalStore().upsert(chatSession({ taskId: null }))

    await watchGeneration()

    expect([useConsoleStore().paneFocus, useChatStore().activeChatId]).toEqual(['chat', CHAT_ID])
    expect(push).toHaveBeenCalledWith({ name: 'console' })
  })

  it('opens a terminal in the drawer, on the screen', async () => {
    useTerminalStore().upsert(chatSession({ taskId: null, kind: 'TERMINAL' }))

    await watchGeneration()

    expect(replace).toHaveBeenCalledWith({ query: { session: CHAT_ID } })
    expect(push).not.toHaveBeenCalled()
  })

  it('restores gallery scroll position and card focus when returning from the viewer', async () => {
    const projectId = 'p-1' as ProjectId
    const diagramId = 'd-1' as DiagramId
    const console_ = useConsoleStore()
    console_.projects = [
      {
        id: projectId,
        companyId: 'c-1' as CompanyId,
        companyName: 'VFORGE',
        title: 'Vega',
        label: 'vega',
        anchor: 'project:vega',
        status: 'ACTIVE',
        repoFolder: '/tmp/vega',
        icon: null,
        iconImageVersion: 0
      } as unknown as Project
    ]
    const summary: DiagramSummary = {
      id: diagramId,
      projectId,
      taskId: null,
      title: 'Order flow',
      question: 'How orders settle',
      kinds: ['sequence'],
      walkthrough: false,
      commitHash: null,
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z'
    }
    const fullDiagram: Diagram = {
      ...summary,
      scenario: null,
      explanation: null,
      sheets: [{ title: 'Flow', kind: 'sequence', mermaid: 'sequenceDiagram\nA->>B: hi', links: {}, walkthrough: null }]
    }
    const { fetchDiagrams, fetchDiagram } = await import('@/features/diagram/api/diagrams.api')
    vi.mocked(fetchDiagrams).mockResolvedValue([summary])
    vi.mocked(fetchDiagram).mockResolvedValue(fullDiagram)

    const page = mount(DiagramsPage, {
      attachTo: document.body,
      global: {
        stubs: {
          DiagramViewer: {
            emits: ['back'],
            template: '<button data-testid="viewer-back" @click="$emit(\'back\')">Back</button>'
          },
          AppCatalogHeader: true,
          LibrarySubNav: true,
          SessionDrawer: true
        }
      }
    })
    await flushPromises()

    const gallery = page.get('[data-testid=diagram-gallery]')
    gallery.element.scrollTop = 240
    await gallery.trigger('scroll')
    await page.get('[data-testid=diagram-card]').trigger('click')
    await flushPromises()

    expect(useDiagramStore().selectedId).toBe(diagramId)
    expect(page.find('[data-testid=viewer-back]').exists()).toBe(true)

    await page.get('[data-testid=viewer-back]').trigger('click')
    await flushPromises()

    const returnedGallery = page.get('[data-testid=diagram-gallery]')
    expect(returnedGallery.element.scrollTop).toBe(240)
    expect(document.activeElement).toBe(page.get('[data-testid=diagram-card]').element)
    page.unmount()
  })
})
