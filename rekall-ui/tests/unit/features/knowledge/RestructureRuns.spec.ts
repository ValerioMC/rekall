import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import RestructureRuns from '@/features/knowledge/components/RestructureRuns.vue'
import * as changesApi from '@/features/knowledge/api/changes.api'
import * as runsApi from '@/features/knowledge/api/runs.api'
import type { SettledChange } from '@/features/knowledge/model/change'
import type { CurrentKnowledge } from '@/features/knowledge/lib/change-detail'
import { asKnowledgeChangeId, asKnowledgeRunId } from '@/model/branded'
import { operations, page, PROJECT, RUN, runChange, waitingRunChange } from './knowledge-fixtures'

vi.mock('@/features/knowledge/api/changes.api')
vi.mock('@/features/knowledge/api/runs.api')

const current: CurrentKnowledge = { sections: [page('s-1', 'Setup')], contexts: [operations], entries: [], components: [], blueprint: '' }

let wrapper: VueWrapper | null = null

function answer(settled: readonly SettledChange[], pending = [] as ReturnType<typeof waitingRunChange>[]): void {
  vi.mocked(changesApi.fetchChanges).mockResolvedValue({ pending, settled })
}

async function render(): Promise<VueWrapper> {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<div />' } }] })
  wrapper = mount(RestructureRuns, {
    props: { projectId: PROJECT, runId: null, current },
    global: { plugins: [router], stubs: { AppMarkdownEditor: true } },
    attachTo: document.body
  })
  await flushPromises()
  return wrapper
}

async function press(view: VueWrapper, testid: string): Promise<void> {
  await view.get(`[data-testid="${testid}"]`).trigger('click')
  await flushPromises()
}

const row = (view: VueWrapper, id: string) => view.get(`[data-testid="run-change-${id}"]`)

beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('a restructure on trial', () => {
  it('says it is not final, and keeps all of it from one key', async () => {
    answer([runChange('c-1', 'Setup', 'ON_TRIAL'), runChange('c-2', 'Deployment', 'ON_TRIAL')])
    const view = await render()

    expect(view.get('[data-testid="run-trial-note"]').text()).toContain('Applied, not final.')
    await press(view, 'run-keep-all')

    expect(runsApi.moveRun).toHaveBeenCalledWith(RUN, 'keep')
  })

  it('keeps one change and reverts another without asking when nothing else goes with it', async () => {
    answer([runChange('c-1', 'Setup', 'ON_TRIAL'), runChange('c-2', 'Deployment', 'ON_TRIAL')])
    const view = await render()

    await row(view, 'c-1').get('[data-testid="run-change-keep"]').trigger('click')
    await flushPromises()
    await row(view, 'c-2').get('[data-testid="run-change-revert"]').trigger('click')
    await flushPromises()

    expect(runsApi.moveRunChange).toHaveBeenNthCalledWith(1, 'c-1', 'keep')
    expect(runsApi.moveRunChange).toHaveBeenNthCalledWith(2, 'c-2', 'revert')
  })

  it('asks first when later changes on the same page go back with it, and names them', async () => {
    const together = runChange('c-1', 'Setup', 'ON_TRIAL', { trial: { alsoReverts: [asKnowledgeChangeId('c-2')], editedSince: false, refusal: null } })
    answer([together, runChange('c-2', 'Local API', 'ON_TRIAL')])
    const view = await render()

    expect(row(view, 'c-1').get('[data-testid="run-change-together"]').text()).toContain('also reverts Local API')
    await row(view, 'c-1').get('[data-testid="run-change-revert"]').trigger('click')
    await flushPromises()
    expect(runsApi.moveRunChange).not.toHaveBeenCalled()
    expect(row(view, 'c-1').get('[data-testid="run-change-ask"]').text()).toContain('also reverts Local API')
    await row(view, 'c-1').get('[data-testid="run-change-confirm"]').trigger('click')
    await flushPromises()

    expect(runsApi.moveRunChange).toHaveBeenCalledWith('c-1', 'revert')
  })

  it('flags a page edited since and says the edit is replaced before it is reverted', async () => {
    const edited = runChange('c-1', 'Contributing', 'ON_TRIAL', { trial: { alsoReverts: [], editedSince: true, refusal: null } })
    answer([edited])
    const view = await render()

    expect(row(view, 'c-1').get('[data-testid="run-change-edited"]').text()).toBe('Edited since')
    await row(view, 'c-1').get('[data-testid="run-change-revert"]').trigger('click')
    await flushPromises()

    expect(row(view, 'c-1').get('[data-testid="run-change-ask"]').text()).toContain('You edited it since, and that edit is replaced.')
    expect(runsApi.moveRunChange).not.toHaveBeenCalled()
  })

  it('asks before reverting all, and says what stays in History', async () => {
    answer([runChange('c-1', 'Setup', 'ON_TRIAL'), runChange('c-2', 'Deployment', 'KEPT')])
    const view = await render()

    await press(view, 'run-revert-all')
    expect(view.get('[data-testid="run-ask-all"]').text()).toContain('stays in its History')
    expect(runsApi.moveRun).not.toHaveBeenCalled()
    await press(view, 'run-ask-confirm')

    expect(runsApi.moveRun).toHaveBeenCalledWith(RUN, 'revert')
  })

  it('shows a change that cannot be reverted with the reason, and offers no revert', async () => {
    const stuck = runChange('c-1', 'Setup', 'KEPT', { trial: { alsoReverts: [], editedSince: false, refusal: 'The record was replaced again.' } })
    answer([stuck])
    const view = await render()

    expect(row(view, 'c-1').get('[data-testid="run-change-revert"]').attributes('disabled')).toBeDefined()
  })
})

describe('a restructure after it was reverted, and one still waiting', () => {
  it('applies a reverted change again, or the whole restructure', async () => {
    answer([runChange('c-1', 'Setup', 'REVERTED'), runChange('c-2', 'Deployment', 'REVERTED')])
    const view = await render()

    await row(view, 'c-1').get('[data-testid="run-change-reapply"]').trigger('click')
    await flushPromises()
    await press(view, 'run-reapply-all')

    expect(runsApi.moveRunChange).toHaveBeenCalledWith('c-1', 'reapply')
    expect(runsApi.moveRun).toHaveBeenCalledWith(RUN, 'reapply')
  })

  it('applies or rejects a waiting restructure as a whole', async () => {
    answer([], [waitingRunChange('c-1', 'Setup'), waitingRunChange('c-2', 'Deployment')])
    const view = await render()

    await press(view, 'run-apply-all')
    await press(view, 'run-reject-all')

    expect(runsApi.moveRun).toHaveBeenNthCalledWith(1, RUN, 'apply')
    expect(runsApi.moveRun).toHaveBeenNthCalledWith(2, RUN, 'reject')
  })

  it('leaves an older restructure readable and offers no way to revert it', async () => {
    const older = runChange('c-1', 'Setup', 'KEPT', { runId: asKnowledgeRunId('old'), updatedAt: '2026-10-01T10:00:00Z' })
    const newer = runChange('c-2', 'Deployment', 'ON_TRIAL', { updatedAt: '2026-11-20T10:00:00Z' })
    answer([older, newer])
    const view = await render()

    await view.setProps({ runId: asKnowledgeRunId('old') })

    expect(view.find('[data-testid="run-revert-all"]').exists()).toBe(false)
    expect(view.find('[data-testid="run-change-revert"]').exists()).toBe(false)
  })
})
