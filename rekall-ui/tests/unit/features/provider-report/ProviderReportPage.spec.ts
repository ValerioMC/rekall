import { flushPromises, mount, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import ProviderReportPage from '@/features/provider-report/components/ProviderReportPage.vue'
import type { TokenDay, TokenTally } from '@/features/tokens/model/token-usage'
import { useTokenUsageStore } from '@/features/tokens/store/tokenUsage.store'
import { asTaskId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'
import { taskFixture } from '../../support/taskFixture'

vi.mock('@/composables/useConsoleLiveUpdates', () => ({ useConsoleLiveUpdates: () => undefined }))
vi.mock('@/components/console/ConsoleHeader.vue', () => ({ default: { template: '<div />' } }))

const taskId = asTaskId('ta')
const unseenId = asTaskId('tb')
const tokenCounts = { inputTokens: 10, cacheCreationTokens: 20, cacheReadTokens: 30, outputTokens: 40 }
const claude: TokenDay = { taskId, day: '2026-11-24', provider: 'CLAUDE', ...tokenCounts }
const codex: TokenDay = { taskId, day: '2026-11-25', provider: 'CODEX', ...tokenCounts, outputTokens: 41 }
const october: TokenDay = { ...claude, day: '2026-10-01', cacheReadTokens: 80 }
const priorYear: TokenDay = { ...codex, day: '2025-12-01' }
const rows: TokenTally[] = [
  { ...claude, stepId: null, cacheReadTokens: 110, inputTokens: 20, outputTokens: 80, cacheCreationTokens: 40 },
  { ...codex, stepId: null, cacheReadTokens: 60, inputTokens: 20, outputTokens: 82, cacheCreationTokens: 40 }
]

async function startPage() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const catalog = useConsoleStore()
  catalog.tasks = [
    { ...taskFixture(taskId), code: 'VG-1', title: 'Review the launch plan', status: 'DONE', acceptedAt: '2026-11-26T00:00:00Z' },
    { ...taskFixture(unseenId), code: 'VG-2', companyName: 'Globex', title: 'Write the release note', status: 'DONE', acceptedAt: '2026-11-25T00:00:00Z' }
  ]
  const usage = useTokenUsageStore()
  usage.tallies = rows
  usage.days = [claude, codex, october, priorYear]
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/report', component: { template: '<div />' } },
      { path: '/provider-report', name: 'provider-report', component: ProviderReportPage },
      { path: '/task/:id/:tab', name: 'task', component: { template: '<div />' } }
    ]
  })
  await router.push('/provider-report')
  return { wrapper: mount(ProviderReportPage, { global: { plugins: [pinia, router] } }), usage, router }
}

function cellTokens(cells: readonly DOMWrapper<Element>[]): string[] {
  return cells.map((cell) => cell.attributes('data-token-count') ?? '')
}

function creditTokens(wrapper: VueWrapper, credit: string): string[] {
  return cellTokens(wrapper.findAll(`[data-testid="provider-table"] [data-credit="${credit}"] [data-token-count]`))
}

function title(wrapper: VueWrapper): string {
  return wrapper.get('[data-testid="pane-title"]').text()
}

async function pickPeriod(wrapper: VueWrapper, start: string): Promise<void> {
  await wrapper.get(`[data-testid="provider-period"][data-period-start="${start}"]`).trigger('click')
  await flushPromises()
}

async function pickGrouping(wrapper: VueWrapper, grouping: string): Promise<void> {
  await wrapper.get(`[data-testid="segment-${grouping}"]`).trigger('click')
  await flushPromises()
}

describe('the provider tokens', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-28T12:00:00Z'))
  })

  afterEach(() => vi.useRealTimers())

  it('opens on all time, with both providers, the closure credit and every period side by side', async () => {
    const { wrapper } = await startPage()

    expect(title(wrapper)).toBe('All time')
    expect(wrapper.get('[data-testid="provider-all-time"]').attributes('aria-current')).toBe('page')
    expect(wrapper.get('[data-testid="time-tokens-node"]').attributes('aria-current')).toBe('page')
    expect(creditTokens(wrapper, 'CLAUDE')[0]).toBe('250')
    expect(creditTokens(wrapper, 'CODEX')[0]).toBe('202')
    expect(creditTokens(wrapper, 'TOTAL')[0]).toBe('452')
    expect(wrapper.get('[data-testid="provider-table"]').text()).toContain('Multiple')
    expect(wrapper.get('[data-testid="provider-table"]').text()).toContain('Not recorded')
    expect(wrapper.find('[data-testid="provider-periods"] [data-period-start="2026-09-01"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="provider-tasks"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows the token split and the tasks of the period picked in the tree', async () => {
    const { wrapper, router } = await startPage()

    await pickPeriod(wrapper, '2026-10-01')

    expect(router.currentRoute.value.query).toEqual({ grouping: 'month', period: '2026-10-01' })
    expect(title(wrapper)).toBe('October 2026')
    expect(creditTokens(wrapper, 'CLAUDE')).toEqual(['150', '10', '20', '80', '40'])
    expect(creditTokens(wrapper, 'TOTAL')).toEqual(['150', '10', '20', '80', '40'])
    expect(wrapper.find('[data-testid="provider-periods"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-task-code]')).toHaveLength(1)
    wrapper.unmount()
  })

  it('opens a period from its row under all time, and says when nothing happened in it', async () => {
    const { wrapper } = await startPage()

    await wrapper.get('[data-testid="provider-periods"] [data-period-start="2026-09-01"] td').trigger('click')
    await flushPromises()

    expect(title(wrapper)).toBe('September 2026')
    expect(wrapper.get('[data-testid="provider-empty"]').text()).toContain('No activity in this period')
    wrapper.unmount()
  })

  it('keeps all time through a new grouping, and moves a picked period to the latest of it', async () => {
    const { wrapper } = await startPage()

    await pickGrouping(wrapper, 'week')
    expect(title(wrapper)).toBe('All time')

    await pickPeriod(wrapper, '2026-11-23')
    expect(title(wrapper)).toBe('23 Nov – 29 Nov 2026')
    expect(wrapper.findAll('[data-task-code]')).toHaveLength(2)

    await pickGrouping(wrapper, 'year')
    expect(title(wrapper)).toBe('2026')
    wrapper.unmount()
  })

  it('splits each task of a period by provider, naming the company where it is needed', async () => {
    const { wrapper } = await startPage()

    await pickPeriod(wrapper, '2026-11-01')

    const row = wrapper.get('[data-task-code="VG-1"]')
    expect(row.text()).toContain('Claude Code')
    expect(row.text()).toContain('Codex')
    expect(cellTokens(row.findAll('[data-token-count]'))).toEqual(['100', '101', '250', '202'])
    expect(row.get('a').attributes('href')).toBe('/task/ta/description')
    expect(row.text()).toContain('acme')
    expect(wrapper.get('[data-task-code="VG-2"]').text()).toContain('Not recorded')
    expect(wrapper.get('[data-task-code="VG-2"]').text()).toContain('Globex')
    wrapper.unmount()
  })

  it('reflects token stream replacements without remounting the report pane and opens a task from the row', async () => {
    const { wrapper, usage, router } = await startPage()
    await pickPeriod(wrapper, '2026-11-01')
    const paneBefore = wrapper.get('[data-testid="provider-pane"]').element

    usage.apply({ taskId, days: [codex], tallies: [{ ...codex, stepId: null }] })
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="provider-pane"]').element).toBe(paneBefore)
    const row = wrapper.get('[data-task-code="VG-1"]')
    expect(row.text()).not.toContain('Claude Code')
    expect(cellTokens(row.findAll('[data-token-count]'))).toEqual(['101', '101'])
    await row.get('td').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/task/ta/description'))
    wrapper.unmount()
  })

  it('copies the task command from the code cell without opening the row', async () => {
    const { wrapper, router } = await startPage()
    await pickPeriod(wrapper, '2026-11-01')

    await wrapper.get('[data-task-code="VG-1"] button').trigger('click')

    expect(await navigator.clipboard.readText()).toBe('/rk project:vega task:ta')
    expect(router.currentRoute.value.name).toBe('provider-report')
    wrapper.unmount()
  })
})
