import { describe, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { openTerminal } from '@/features/claude/api/terminal.api'
import type { DiagramId, ProjectId, TaskId } from '@/model/branded'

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
})
