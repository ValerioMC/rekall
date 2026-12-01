import { createPinia } from 'pinia'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AccountUsageMeter from '@/components/console/AccountUsageMeter.vue'
import HeaderStatus from '@/components/console/HeaderStatus.vue'
import { fetchAntigravityUsage } from '@/features/antigravity/api/antigravity.api'
import { fetchClaudeUsage } from '@/features/claude/api/claude.api'
import { fetchCodexUsage } from '@/features/codex/api/codex.api'

vi.mock('@/features/antigravity/api/antigravity.api', () => ({ fetchAntigravityUsage: vi.fn() }))
vi.mock('@/features/codex/api/codex.api', () => ({ fetchCodexUsage: vi.fn() }))
vi.mock('@/features/claude/api/claude.api', () => ({ fetchClaudeUsage: vi.fn() }))

enableAutoUnmount(afterEach)

function mountHeader() {
  vi.mocked(fetchClaudeUsage).mockResolvedValue({
    status: 'OK',
    fetchedAt: '',
    retryAt: null,
    limits: [{ key: 'session', label: 'Session', percent: 42, severity: 'NORMAL', resetsAt: null }]
  })
  return mount(HeaderStatus, {
    global: { plugins: [createPinia()], stubs: { QueueBeacon: true, KnowledgeCountSegment: true } }
  })
}

describe('Antigravity usage in the header', () => {
  it('renders Antigravity right after Codex and displays all quota buckets on hover', async () => {
    vi.mocked(fetchCodexUsage).mockResolvedValue({
      status: 'OK',
      primary: { usedPercent: 20, resetsAt: null, windowDurationMins: 300 },
      secondary: null
    })
    vi.mocked(fetchAntigravityUsage).mockResolvedValue({
      status: 'OK',
      fetchedAt: '2026-12-01T19:00:00Z',
      buckets: [
        {
          id: 'gemini-weekly',
          group: 'Gemini Models',
          name: 'Weekly Limit Remaining',
          window: 'weekly',
          usedPercent: 3.1,
          resetsAt: '2026-12-08T19:32:23Z'
        },
        {
          id: 'gemini-5h',
          group: 'Gemini Models',
          name: 'Five Hour Limit Remaining',
          window: '5h',
          usedPercent: 14.5,
          resetsAt: '2026-12-02T00:32:23Z'
        }
      ]
    })

    const header = mountHeader()
    await flushPromises()

    const meters = header.findAllComponents(AccountUsageMeter)
    expect(meters).toHaveLength(3)
    expect(meters.map((meter) => meter.props('provider'))).toEqual(['CLAUDE', 'CODEX', 'ANTIGRAVITY'])

    const antigravity = header.get('[data-testid="antigravity-usage"]')
    const trigger = antigravity.get('button')
    expect(trigger.find('svg[data-provider="ANTIGRAVITY"]').exists()).toBe(true)
    expect(trigger.text()).toContain('15%')

    await antigravity.trigger('mouseenter')
    expect(antigravity.get('[role="group"]').attributes('aria-label')).toBe('Antigravity usage')
    expect(antigravity.text()).toContain('Gemini · 5-hour')
    expect(antigravity.text()).toContain('Gemini · Weekly')

    await antigravity.get('[data-testid="usage-check-again"]').trigger('click')
    expect(fetchAntigravityUsage).toHaveBeenLastCalledWith(true)
  })

  it('omits the Antigravity meter when the CLI is missing', async () => {
    vi.mocked(fetchCodexUsage).mockResolvedValue({ status: 'CLI_MISSING' })
    vi.mocked(fetchAntigravityUsage).mockResolvedValue({ status: 'CLI_MISSING' })

    const header = mountHeader()
    await flushPromises()

    expect(header.find('[data-testid="antigravity-usage"]').exists()).toBe(false)
    expect(header.findAllComponents(AccountUsageMeter)).toHaveLength(1)
  })
})
