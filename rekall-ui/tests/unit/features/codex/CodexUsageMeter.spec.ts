import { createPinia } from 'pinia'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AccountUsageMeter from '@/components/console/AccountUsageMeter.vue'
import HeaderStatus from '@/components/console/HeaderStatus.vue'
import { fetchClaudeUsage } from '@/features/claude/api/claude.api'
import { fetchCodexUsage } from '@/features/codex/api/codex.api'

vi.mock('@/features/codex/api/codex.api', () => ({ fetchCodexUsage: vi.fn() }))
vi.mock('@/features/claude/api/claude.api', () => ({ fetchClaudeUsage: vi.fn() }))

enableAutoUnmount(afterEach)

function mountHeader() {
  vi.mocked(fetchClaudeUsage).mockResolvedValue({
    status: 'OK',
    fetchedAt: '',
    retryAt: null,
    limits: [{ key: 'session', label: 'Session', percent: 61, severity: 'NORMAL', resetsAt: null }]
  })
  return mount(HeaderStatus, { global: { plugins: [createPinia()], stubs: { QueueBeacon: true, KnowledgeCountSegment: true } } })
}

describe('account usage in the header', () => {
  it('renders the same ring and hover and keyboard interactions for each provider', async () => {
    vi.mocked(fetchCodexUsage).mockResolvedValue({
      status: 'OK',
      primary: { usedPercent: 27, resetsAt: null, windowDurationMins: 300 },
      secondary: { usedPercent: 53, resetsAt: null, windowDurationMins: 10080 }
    })
    const header = mountHeader()
    await flushPromises()

    expect(header.findAllComponents(AccountUsageMeter)).toHaveLength(2)
    for (const [provider, name, percent] of [['claude', 'Claude', 61], ['codex', 'Codex', 27]] as const) {
      const meter = header.get(`[data-testid="${provider}-usage"]`)
      const trigger = meter.get('button')
      const arc = trigger.get('[data-testid="usage-progress"]')
      expect(arc.attributes('pathLength')).toBe('100')
      expect(arc.attributes('stroke-dashoffset')).toBe(String(100 - percent))
      expect(trigger.attributes('aria-label')).toBe(`${name} session at ${percent}%`)

      await meter.trigger('mouseenter')
      expect(meter.get('[role="group"]').attributes('aria-label')).toBe(`${name} usage`)
      await meter.trigger('mouseleave')
      expect(meter.find('[role="group"]').exists()).toBe(false)

      await trigger.trigger('focusin')
      expect(trigger.attributes('aria-expanded')).toBe('true')
      await trigger.trigger('keydown', { key: 'Escape' })
      expect(trigger.attributes('aria-expanded')).toBe('false')
    }

    const codex = header.get('[data-testid="codex-usage"]')
    await codex.trigger('mouseenter')
    expect(codex.text()).toContain('5-hour window')
    expect(codex.text()).toContain('7-day window')
    expect(codex.text()).toContain('53%')
    expect(codex.findAll('li [style]').map((bar) => bar.attributes('style'))).toEqual(['width: 27%;', 'width: 53%;'])

    await codex.get('[data-testid="usage-check-again"]').trigger('click')
    expect(fetchCodexUsage).toHaveBeenLastCalledWith(true)
    expect(fetchClaudeUsage).toHaveBeenCalledWith(false)
  })

  it('marks each meter with its provider instead of its name once both are shown', async () => {
    vi.mocked(fetchCodexUsage).mockResolvedValue({
      status: 'OK',
      primary: { usedPercent: 27, resetsAt: null, windowDurationMins: 300 },
      secondary: null
    })
    const header = mountHeader()
    await flushPromises()

    for (const provider of ['claude', 'codex'] as const) {
      const trigger = header.get(`[data-testid="${provider}-usage"] button`)
      expect(trigger.find(`svg[data-provider="${provider.toUpperCase()}"]`).exists()).toBe(true)
      expect(trigger.text()).not.toMatch(/Claude|Codex/)
    }
  })

  it('shows a real zero on an empty track and fills the track at 100 percent', async () => {
    vi.mocked(fetchCodexUsage).mockResolvedValue({
      status: 'OK',
      primary: { usedPercent: 0, resetsAt: null, windowDurationMins: 300 },
      secondary: null
    })
    const header = mountHeader()
    await flushPromises()

    const codex = header.get('[data-testid="codex-usage"]')
    const trigger = codex.get('button')
    expect(trigger.text()).toBe('0%')
    expect(trigger.find('[data-testid="usage-progress"]').exists()).toBe(false)

    vi.mocked(fetchCodexUsage).mockResolvedValue({
      status: 'OK',
      primary: { usedPercent: 100, resetsAt: null, windowDurationMins: 300 },
      secondary: null
    })
    await codex.trigger('mouseenter')
    await codex.get('[data-testid="usage-check-again"]').trigger('click')
    await flushPromises()

    expect(trigger.text()).toBe('100%')
    expect(trigger.get('[data-testid="usage-progress"]').attributes('stroke-dashoffset')).toBe('0')
  })

  it('joins the queue to the usage meters with a separator', async () => {
    vi.mocked(fetchCodexUsage).mockResolvedValue({ status: 'CLI_MISSING' })
    const header = mountHeader()
    await flushPromises()

    const queue = header.get('queue-beacon-stub').element
    expect(queue.previousElementSibling?.getAttribute('aria-hidden')).toBe('true')
    expect(queue.previousElementSibling?.previousElementSibling?.getAttribute('data-testid')).toBe('claude-usage')
  })

  it('opens the capsule on the first reading, with no separator ahead of it', async () => {
    vi.mocked(fetchCodexUsage).mockResolvedValue({ status: 'CLI_MISSING' })
    const header = mountHeader()
    await flushPromises()

    expect(header.get('[data-testid="claude-usage"]').element.previousElementSibling).toBeNull()
  })

  it('omits the Codex meter when the CLI is missing', async () => {
    vi.mocked(fetchCodexUsage).mockResolvedValue({ status: 'CLI_MISSING' })
    const header = mountHeader()
    await flushPromises()
    expect(header.find('[data-testid="codex-usage"]').exists()).toBe(false)
    expect(header.findAllComponents(AccountUsageMeter)).toHaveLength(1)
  })
})
