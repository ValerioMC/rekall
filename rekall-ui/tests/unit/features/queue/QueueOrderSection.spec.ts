import { createPinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import QueueOrderRow from '@/features/queue/components/QueueOrderRow.vue'
import QueueOrderSection from '@/features/queue/components/QueueOrderSection.vue'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { Terminal } from '@/features/claude/model/terminal'
import {
  EMPTY_RUN_QUEUE,
  asRunQueueItemId,
  runProgress,
  type RunQueue,
  type RunQueueItem,
  type RunQueueItemState
} from '@/features/queue/model/runQueue'
import { asTaskId } from '@/model/branded'

function item(id: string, state: RunQueueItemState): RunQueueItem {
  return {
    id: asRunQueueItemId(id),
    provider: 'CLAUDE',
    claudeOptions: null,
    codexOptions: null,
    antigravityOptions: null,
    taskId: asTaskId(`t-${id}`),
    taskTitle: `Report ${id}`,
    taskCode: `t-${id}`,
    projectLabel: 'vega',
    anchor: `project:vega task:t-${id}`,
    position: 0,
    state,
    detail: null,
    startedAt: null,
    finishedAt: null,
    steps: [],
    waitingFor: []
  }
}

function mountSection(...items: RunQueueItem[]) {
  const queue: RunQueue = { ...EMPTY_RUN_QUEUE, items }
  return mount(QueueOrderSection, {
    props: { queue, progress: runProgress(queue), busy: false },
    global: { plugins: [createPinia()], stubs: { QueueTaskPicker: true } }
  })
}

describe('the order of the run queue', () => {
  it('says so when nothing is queued', () => {
    const section = mountSection()

    expect(section.find('[data-testid="run-queue-empty"]').exists()).toBe(true)
    expect(section.find('[data-testid="run-queue-clear"]').exists()).toBe(false)
  })

  it('counts moves among the waiting tasks only, so a finished one never shifts the places', async () => {
    const section = mountSection(item('a', 'FINISHED'), item('b', 'QUEUED'), item('c', 'QUEUED'))
    const rows = section.findAllComponents(QueueOrderRow)
    const rowAt = (index: number) => {
      const row = rows[index]
      if (!row) throw new Error(`no row at ${index}`)
      return row
    }

    rowAt(2).vm.$emit('move', -1)
    rowAt(1).vm.$emit('move', -1)
    rowAt(1).vm.$emit('move', 1)
    await section.vm.$nextTick()

    expect(section.emitted('move')).toEqual([[expect.objectContaining({ id: 'c' }), 0], [expect.objectContaining({ id: 'b' }), 1]])
  })

  it('offers to clear the finished ones and asks the panel to do it', async () => {
    const section = mountSection(item('a', 'FINISHED'), item('b', 'QUEUED'))

    await section.get('[data-testid="run-queue-clear"]').trigger('click')

    expect(section.emitted('clear')).toHaveLength(1)
  })

  it('preserves row identities across queue state transitions and reorders', async () => {
    const initial = [item('a', 'QUEUED'), item('b', 'QUEUED'), item('c', 'FAILED')]
    const section = mountSection(...initial)
    const firstRowBefore = section.findAll('[data-testid="run-queue-item"]')[0]!.element
    const secondRowBefore = section.findAll('[data-testid="run-queue-item"]')[1]!.element

    const reordered: RunQueue = {
      ...EMPTY_RUN_QUEUE,
      state: 'RUNNING',
      items: [item('b', 'RUNNING'), item('a', 'QUEUED'), item('c', 'FAILED')]
    }
    await section.setProps({ queue: reordered, progress: runProgress(reordered) })

    const rowsAfter = section.findAll('[data-testid="run-queue-item"]')
    expect(rowsAfter[0]!.element).toBe(secondRowBefore)
    expect(rowsAfter[0]!.attributes('data-state')).toBe('RUNNING')
    expect(rowsAfter[1]!.element).toBe(firstRowBefore)
    expect(rowsAfter[2]!.attributes('data-state')).toBe('FAILED')
  })

  it('distinguishes the saved launch from the active provider resuming the same step', async () => {
    const running = {
      ...item('a', 'RUNNING'),
      provider: 'CODEX' as const,
      codexOptions: { model: 'gpt-fixture', effort: 'high', skipPermissions: true },
      detail: 'Switched from Codex to Claude Code. Codex reached hard quota. Resuming step 3 in the same working directory.'
    }
    const section = mountSection(running)
    useTerminalStore().terminals = [{ taskId: running.taskId, provider: 'CLAUDE', live: true } as Terminal]
    await section.vm.$nextTick()

    expect(section.get('[aria-label="Saved launch settings"]').text()).toContain('Codex')
    expect(section.get('[data-testid="run-queue-effort"]').text()).toBe('High')
    expect(section.get('[data-testid="run-queue-active-provider"]').text()).toContain('Claude Code')
    expect(section.get('[data-testid="run-queue-reason"]').text()).toContain('Resuming step 3 in the same working directory.')
  })

  it('shows the interrupted step and recheck time while no alternative is available', () => {
    const section = mountSection({
      ...item('a', 'QUEUED'),
      detail: 'Waiting to resume step 3. Codex reached hard quota. Recheck at 2026-09-23T12:00:00Z.'
    })

    expect(section.get('[data-testid="run-queue-reason"]').text()).toContain('Waiting to resume step 3')
    expect(section.get('[data-testid="run-queue-reason"]').text()).toContain('Recheck at 2026-09-23T12:00:00Z')
    expect(section.find('[data-testid="run-queue-watch"]').exists()).toBe(false)
  })
})
