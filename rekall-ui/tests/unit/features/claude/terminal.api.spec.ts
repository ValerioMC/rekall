import { describe, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { openTerminal } from '@/features/claude/api/terminal.api'
import { TerminalSchema } from '@/features/claude/api/schemas/terminal.schema'
import { asKnowledgeChangeId, asProjectSectionId, type DiagramId, type ProjectId, type TaskId } from '@/model/branded'

vi.mock('@/api/client', () => ({ apiClient: vi.fn(async () => ({})), request: (operation: () => Promise<unknown>) => operation() }))

describe('opening a terminal', () => {
  it.each([
    [3, 3],
    [undefined, null]
  ])('sends the step an enrich session is about: %s', async (step, sent) => {
    await openTerminal({ taskId: 't1' as TaskId }, { skipPermissions: false, mode: 'ENRICH', step }).catch(() => undefined)

    expect(apiClient).toHaveBeenLastCalledWith(
      '/api/tasks/t1/terminals',
      expect.objectContaining({ body: expect.objectContaining({ mode: 'ENRICH', step: sent }) })
    )
  })

  it('sends the diagramId when reconciling a diagram', async () => {
    await openTerminal(
      { projectId: 'p1' as ProjectId },
      { skipPermissions: false, mode: 'RECONCILE_DIAGRAM', diagramId: 'd1' as DiagramId }
    ).catch(() => undefined)

    expect(apiClient).toHaveBeenLastCalledWith(
      '/api/projects/p1/terminals',
      expect.objectContaining({ body: expect.objectContaining({ mode: 'RECONCILE_DIAGRAM', diagramId: 'd1' }) })
    )
  })

  it('sends the diagram, the step and the question when asking about a walkthrough step', async () => {
    await openTerminal(
      { projectId: 'p1' as ProjectId },
      { skipPermissions: false, mode: 'ASK_STEP', diagramId: 'd1' as DiagramId, walkthroughStep: '1#3', request: 'Why here?' }
    ).catch(() => undefined)

    expect(apiClient).toHaveBeenLastCalledWith(
      '/api/projects/p1/terminals',
      expect.objectContaining({ body: expect.objectContaining({ mode: 'ASK_STEP', diagramId: 'd1', walkthroughStep: '1#3', request: 'Why here?' }) })
    )
  })

  it.each([
    ['a saved page', { kind: 'page', id: asProjectSectionId('s-1') }],
    ['a waiting proposal', { kind: 'change', id: asKnowledgeChangeId('c-1') }]
  ] as const)('sends the typed target of %s with the discussion mode', async (_name, discussion) => {
    await openTerminal({ projectId: 'p1' as ProjectId }, { skipPermissions: false, mode: 'DISCUSS_PAGE', discussion }).catch(() => undefined)

    expect(apiClient).toHaveBeenLastCalledWith(
      '/api/projects/p1/terminals',
      expect.objectContaining({ body: expect.objectContaining({ mode: 'DISCUSS_PAGE', discussion }) })
    )
  })

  it('sends the place and the topic of a principle discussion beside its idea', async () => {
    const principle = { language: 'Rust', framework: 'Axum', topic: 'Errors' }
    await openTerminal(
      { projectId: 'p1' as ProjectId },
      { skipPermissions: false, mode: 'DISCUSS_PRINCIPLE', request: 'Map errors once', principle }
    ).catch(() => undefined)

    expect(apiClient).toHaveBeenLastCalledWith(
      '/api/projects/p1/terminals',
      expect.objectContaining({ body: expect.objectContaining({ mode: 'DISCUSS_PRINCIPLE', request: 'Map errors once', principle }) })
    )
  })

  it('leaves the discussion out of every other launch', async () => {
    await openTerminal({ projectId: 'p1' as ProjectId }, { skipPermissions: false, mode: 'HARVEST' }).catch(() => undefined)

    const options = vi.mocked(apiClient).mock.lastCall?.[1] as { body: Record<string, unknown> }
    expect(options.body).not.toHaveProperty('discussion')
  })
})

describe('reading a terminal mode', () => {
  const stored = {
    id: '6f0c2a54-6d2e-4a7e-9a39-4b0f1f3d7c10',
    projectId: '0d1c2b3a-4f5e-4a6b-8c7d-9e0f1a2b3c4d',
    taskId: null,
    anchors: 'task:RK-12',
    workingDir: '/code/vega',
    projectLabel: 'vega',
    taskCode: 'RK-12',
    taskTitle: 'Plan',
    skipPermissions: false,
    model: null,
    effort: null,
    live: true,
    startedAt: '2026-01-01T00:00:00Z',
    lastActivityAt: '2026-01-01T00:00:00Z'
  }

  it('loads a session saved in the retired plan-flow mode as a plan', () => {
    expect(TerminalSchema.parse({ ...stored, mode: 'PLAN_FLOW' }).mode).toBe('PLAN')
  })

  it('keeps rejecting a mode it never knew', () => {
    expect(TerminalSchema.safeParse({ ...stored, mode: 'PLAN_ALL' }).success).toBe(false)
  })

  it('reads a session that discusses the whole knowledge base', () => {
    expect(TerminalSchema.parse({ ...stored, mode: 'DISCUSS_KNOWLEDGE' }).mode).toBe('DISCUSS_KNOWLEDGE')
  })

  it('reads what a principle discussion was opened with, its unset places left out', () => {
    const principle = { language: 'Rust', framework: null, topic: null, idea: 'Map errors once' }

    expect(TerminalSchema.parse({ ...stored, mode: 'DISCUSS_PRINCIPLE', principle })).toMatchObject({
      mode: 'DISCUSS_PRINCIPLE',
      principle: { language: 'Rust', framework: undefined, topic: undefined, idea: 'Map errors once' }
    })
  })
})
