import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useDiagramStore } from '@/features/diagram/store/diagram.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useToastStore } from '@/stores/toast.store'
import { ApiError } from '@/api/client'
import { REPORT, VEGA, summary } from './diagram.fixtures'
import type { Terminal } from '@/features/claude/model/terminal'
import type { Diagram, DiagramDrift } from '@/features/diagram/model/diagram'
import type { DiagramId, TerminalId } from '@/model/branded'

const api = {
  fetchDiagrams: vi.fn(),
  fetchDiagram: vi.fn(),
  createDiagram: vi.fn(),
  deleteDiagram: vi.fn(),
  fetchDiagramDrift: vi.fn(),
  fetchDiagramDriftSummaries: vi.fn(),
  relinkDiagram: vi.fn()
}

vi.mock('@/features/diagram/api/diagrams.api', () => ({
  fetchDiagrams: (...a: unknown[]) => api.fetchDiagrams(...a),
  fetchDiagram: (...a: unknown[]) => api.fetchDiagram(...a),
  createDiagram: (...a: unknown[]) => api.createDiagram(...a),
  deleteDiagram: (...a: unknown[]) => api.deleteDiagram(...a),
  fetchDiagramDrift: (...a: unknown[]) => api.fetchDiagramDrift(...a),
  fetchDiagramDriftSummaries: (...a: unknown[]) => api.fetchDiagramDriftSummaries(...a),
  relinkDiagram: (...a: unknown[]) => api.relinkDiagram(...a)
}))

function diagram(id: string, taskId: typeof REPORT | null = null): Diagram {
  return { ...summary(id, VEGA, taskId), scenario: null, explanation: null, sheets: [] }
}

function drift(id: string, status: DiagramDrift['status'], canRelinkLines = false): DiagramDrift {
  return { diagramId: id as DiagramId, status, commitHash: 'c8bce30aa', currentHead: '4e1d0a2bb', canRelinkLines, driftedLinks: [] }
}

/** Generations start before the fixtures' diagrams are written, unless a test says otherwise. */
const BEFORE_FIXTURES = Date.parse('2026-10-01T09:00:00Z')
const AFTER_FIXTURES = Date.parse('2026-10-01T11:00:00Z')

function opened(id: string): Terminal {
  return { id: id as TerminalId, projectId: VEGA, taskId: null, anchors: 'project:vega', workingDir: '/code/vega', projectLabel: 'vega', taskCode: null, taskTitle: null, mode: 'GENERATE', provider: 'CLAUDE', skipPermissions: false, model: null, effort: null, kind: 'TERMINAL', live: true, awaitingPermission: false, worksSteps: false, chatState: null, startedAt: '', lastActivityAt: '', connections: [] }
}

describe('the diagram store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    sessionStorage.clear()
    Object.values(api).forEach((mock) => mock.mockReset())
    api.fetchDiagramDrift.mockImplementation(async (id: string) => drift(id, 'FRESH'))
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(BEFORE_FIXTURES)
  })

  afterEach(() => vi.useRealTimers())

  it('loads the gallery without opening a diagram', async () => {
    api.fetchDiagrams.mockResolvedValue([summary('d1', VEGA)])
    const store = useDiagramStore()
    await store.load()
    expect(store.summaries).toHaveLength(1)
    expect(store.selectedId).toBeNull()
    expect(api.fetchDiagram).not.toHaveBeenCalled()
  })

  it('generates on the project alone when no task is named, and on the task when one is', async () => {
    const terminals = useTerminalStore()
    terminals.openForProject = vi.fn().mockResolvedValue(opened('term-p'))
    terminals.openForTask = vi.fn().mockResolvedValue(opened('term-t'))
    const store = useDiagramStore()

    await store.generate({ projectId: VEGA, taskId: null, request: 'checkout', kinds: ['sequence'], walkthrough: false })
    expect(terminals.openForProject).toHaveBeenCalledWith(VEGA, expect.objectContaining({ mode: 'GENERATE', request: 'checkout', kinds: ['sequence'] }))

    await store.generate({ projectId: VEGA, taskId: REPORT, request: 'report', kinds: ['state'], walkthrough: false })
    expect(terminals.openForTask).toHaveBeenCalledWith(REPORT, expect.objectContaining({ kinds: ['state'] }))
    expect(store.pending.map((generation) => generation.terminalId)).toEqual(['term-t', 'term-p'])
  })

  it('asks for a walkthrough with the explain mode and no kinds', async () => {
    const terminals = useTerminalStore()
    terminals.openForProject = vi.fn().mockResolvedValue(opened('term-e'))
    const store = useDiagramStore()

    const started = await store.generate({ projectId: VEGA, taskId: null, request: 'checkout', kinds: ['sequence'], walkthrough: true })

    expect(terminals.openForProject).toHaveBeenCalledWith(VEGA, expect.objectContaining({ mode: 'EXPLAIN', request: 'checkout', kinds: [] }))
    expect(started.walkthrough).toBe(true)
  })

  it('a diagram arriving for a pending generation answers it and is marked as arrived', async () => {
    const terminals = useTerminalStore()
    terminals.openForProject = vi.fn().mockResolvedValue(opened('term-p'))
    const store = useDiagramStore()
    await store.generate({ projectId: VEGA, taskId: null, request: 'checkout', kinds: ['sequence'], walkthrough: false })

    await store.applyEvent({ diagramId: 'd9' as DiagramId, diagram: summary('d9', VEGA), deleted: false })

    expect(store.pending).toEqual([])
    expect(store.arrivedId).toBe('d9')
    expect(store.summaries[0]?.id).toBe('d9')
  })

  it('a diagram that arrived while no stream was listening answers its generation on the next load', async () => {
    const terminals = useTerminalStore()
    terminals.openForTask = vi.fn().mockResolvedValue(opened('term-t'))
    const store = useDiagramStore()
    await store.generate({ projectId: VEGA, taskId: REPORT, request: 'report', kinds: ['state'], walkthrough: false })
    api.fetchDiagrams.mockResolvedValue([summary('d9', VEGA, REPORT)])

    await store.load()

    expect(store.pending).toEqual([])
    expect(store.arrivedId).toBe('d9')
  })

  it('a diagram written before the generation started does not answer it', async () => {
    vi.setSystemTime(AFTER_FIXTURES)
    const terminals = useTerminalStore()
    terminals.openForProject = vi.fn().mockResolvedValue(opened('term-p'))
    const store = useDiagramStore()
    await store.generate({ projectId: VEGA, taskId: null, request: 'checkout', kinds: ['sequence'], walkthrough: false })
    api.fetchDiagrams.mockResolvedValue([summary('d1', VEGA)])

    await store.load()

    expect(store.pending.map((generation) => generation.terminalId)).toEqual(['term-p'])
    expect(store.arrivedId).toBeNull()
  })

  it('a diagram on another task of the project does not answer the generation', async () => {
    const terminals = useTerminalStore()
    terminals.openForProject = vi.fn().mockResolvedValue(opened('term-p'))
    const store = useDiagramStore()
    await store.generate({ projectId: VEGA, taskId: null, request: 'checkout', kinds: ['sequence'], walkthrough: false })

    await store.applyEvent({ diagramId: 'd9' as DiagramId, diagram: summary('d9', VEGA, REPORT), deleted: false })

    expect(store.pending).toHaveLength(1)
  })

  it('a deleted diagram leaves the gallery and closes when it was open', async () => {
    api.fetchDiagram.mockResolvedValue(diagram('d1'))
    const store = useDiagramStore()
    await store.applyEvent({ diagramId: 'd1' as DiagramId, diagram: summary('d1', VEGA), deleted: false })
    await store.open('d1' as DiagramId)

    await store.applyEvent({ diagramId: 'd1' as DiagramId, diagram: null, deleted: true })

    expect(store.summaries).toEqual([])
    expect(store.selectedId).toBeNull()
  })

  it('reads the drift of a diagram it opens, and of every diagram for the gallery', async () => {
    api.fetchDiagram.mockResolvedValue(diagram('d1'))
    api.fetchDiagramDrift.mockResolvedValue({ ...drift('d1', 'DRIFTED', true), driftedLinks: [] })
    api.fetchDiagramDriftSummaries.mockResolvedValue([{ diagramId: 'd2', status: 'DRIFTED', driftedCount: 2, canRelinkLines: false }])
    const store = useDiagramStore()

    await store.open('d1' as DiagramId)
    await store.loadDriftSummaries(VEGA)

    expect(store.currentDrift?.status).toBe('DRIFTED')
    expect(api.fetchDiagramDriftSummaries).toHaveBeenCalledWith(VEGA)
    expect(store.driftById.d1).toEqual({ diagramId: 'd1', status: 'DRIFTED', driftedCount: 0, canRelinkLines: true })
    expect(store.driftById.d2?.driftedCount).toBe(2)
  })

  it('updates shifted lines in place, reads the drift again and says so', async () => {
    api.fetchDiagram.mockResolvedValue(diagram('d1'))
    const store = useDiagramStore()
    await store.open('d1' as DiagramId)
    api.relinkDiagram.mockResolvedValue({ ...diagram('d1'), commitHash: '4e1d0a2bb', title: 'Relinked' })

    await store.relinkShifted('d1' as DiagramId)

    expect(store.current?.title).toBe('Relinked')
    expect(store.summaries[0]?.commitHash).toBe('4e1d0a2bb')
    expect(api.fetchDiagramDrift).toHaveBeenCalledTimes(2)
    expect(useToastStore().toasts.map((toast) => toast.message)).toEqual(['Shifted lines updated. The links match the code at 4e1d0a2.'])
  })

  it('keeps a refused update of shifted lines as the reason, not a failure', async () => {
    api.relinkDiagram.mockRejectedValue(new ApiError(409, 'The cited files have uncommitted changes: commit them, then update the shifted lines.', 'c1'))
    const store = useDiagramStore()

    await store.relinkShifted('d1' as DiagramId)

    expect(store.relinkRefusals.d1).toContain('commit them')
    expect(useToastStore().toasts).toEqual([])
  })

  it('reconciles on the diagram\'s task with the reconcile mode and its id', async () => {
    const terminals = useTerminalStore()
    terminals.openForTask = vi.fn().mockResolvedValue(opened('term-r'))
    const store = useDiagramStore()

    const started = await store.reconcile(diagram('d1', REPORT))

    expect(terminals.openForTask).toHaveBeenCalledWith(REPORT, expect.objectContaining({ mode: 'RECONCILE_DIAGRAM', diagramId: 'd1' }))
    expect(started.reconciles).toBe('d1')
    expect(store.reconciling('d1' as DiagramId)?.terminalId).toBe('term-r')
  })

  it('settles a reconciliation only when its own diagram comes back rewritten', async () => {
    const terminals = useTerminalStore()
    terminals.openForProject = vi.fn().mockResolvedValue(opened('term-r'))
    const store = useDiagramStore()
    await store.reconcile(diagram('d1'))
    vi.setSystemTime(AFTER_FIXTURES)

    await store.applyEvent({ diagramId: 'd9' as DiagramId, diagram: { ...summary('d9', VEGA), updatedAt: '2026-10-01T11:00:00Z' }, deleted: false })
    expect(store.pending).toHaveLength(1)

    await store.applyEvent({ diagramId: 'd1' as DiagramId, diagram: { ...summary('d1', VEGA), updatedAt: '2026-10-01T11:00:00Z' }, deleted: false })
    expect(store.pending).toEqual([])
    expect(api.fetchDiagramDrift).toHaveBeenCalledWith('d1')
  })
})
