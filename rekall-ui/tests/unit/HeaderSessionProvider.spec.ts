import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { preferredEffort, setPreferredEffort, setPreferredModel } from '@/common/config/claude-launch'
import { codexPreferences, launchChoices, setCodexModel, setPreferredProvider } from '@/common/config/session-launch'
import HeaderSessionProvider from '@/components/shell/HeaderSessionProvider.vue'
import { fetchCodexModels } from '@/features/codex/api/codex.api'
import type { ClaudeModel } from '@/features/claude/model/claude'
import { installStorage } from './support/memoryStorage'

const fetchClaudeModels = vi.fn<() => Promise<ClaudeModel[]>>()

vi.mock('@/features/claude/api/claude.api', () => ({
  fetchClaudeModels: () => fetchClaudeModels(),
  fetchClaudeInstallation: vi.fn(),
  installClaudeIntegration: vi.fn(),
  fetchCommandUpdateState: vi.fn()
}))

vi.mock('@/features/codex/api/codex.api', () => ({
  fetchCodexSetup: vi.fn(),
  fetchCodexModels: vi.fn()
}))

vi.mock('@/features/antigravity/api/antigravity.api', () => ({
  fetchAntigravitySetup: vi.fn(),
  fetchAntigravityModels: vi.fn().mockResolvedValue([{ model: 'gemini-pro', displayName: 'Gemini Pro' }])
}))

function offered(value: string, displayName: string, levels: string[] | null): ClaudeModel {
  return { value, displayName, resolvedModel: value, supportsEffort: levels !== null, supportedEffortLevels: levels }
}

const OPUS = offered('opus', 'Opus 5.5', ['low', 'medium', 'high', 'xhigh', 'max'])
const SONNET = offered('sonnet', 'Sonnet 5.5', ['low', 'medium', 'high'])
const HAIKU = offered('haiku', 'Haiku 5.5', null)

let keycap: VueWrapper | null = null

async function openMenu(): Promise<VueWrapper> {
  const Blank = defineComponent({ template: '<div />' })
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:any(.*)*', component: Blank }] })
  await router.push('/tasks/1')
  keycap = mount(HeaderSessionProvider, { attachTo: document.body, global: { plugins: [router] } })
  await keycap.get('[data-testid="header-session-provider"]').trigger('click')
  await flushPromises()
  return keycap
}

function menuButton(selector: string): HTMLButtonElement {
  const found = document.querySelector<HTMLButtonElement>(`[data-testid="header-session-menu"] ${selector}`)
  if (!found) throw new Error(`no ${selector} in the menu`)
  return found
}

function offeredEfforts(): string[] {
  return [...document.querySelectorAll<HTMLElement>('[data-effort-option]')].map((step) => step.dataset.effortOption ?? '')
}

describe('the session provider menu', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    fetchClaudeModels.mockResolvedValue([OPUS, SONNET, HAIKU])
  })

  afterEach(() => {
    keycap?.unmount()
    keycap = null
  })

  it('saves a model and an effort as the default the next launch starts with, and names them on the keycap', async () => {
    const wrapper = await openMenu()

    menuButton('[data-model-option="opus"]').click()
    await flushPromises()
    menuButton('[data-effort-option="high"]').click()
    await flushPromises()

    expect(launchChoices('CLAUDE')).toMatchObject({ model: 'opus', effort: 'high' })
    const legend = wrapper.get('[data-testid="header-session-legend"]').text()
    expect(legend).toContain('Opus 5.5')
    expect(legend).toContain('High effort')
    expect(document.querySelector('[data-testid="header-session-menu"]')).not.toBeNull()
  })

  it('offers only the levels the model takes, and resets an effort the next model cannot take', async () => {
    setPreferredModel('opus')
    setPreferredEffort('max')
    await openMenu()
    expect(offeredEfforts()).toEqual(['default', 'low', 'medium', 'high', 'xhigh', 'max'])

    menuButton('[data-model-option="sonnet"]').click()
    await flushPromises()

    expect(offeredEfforts()).toEqual(['default', 'low', 'medium', 'high'])
    expect(preferredEffort()).toBe('default')
  })

  it('says a model that takes no effort has none to choose', async () => {
    setPreferredModel('haiku')
    await openMenu()

    expect(document.querySelector('[data-testid="launch-effort-none"]')?.textContent).toContain('Haiku 5.5 takes no effort level')
    expect(offeredEfforts()).toEqual([])
  })

  it('gives Antigravity a model and no effort', async () => {
    setPreferredProvider('ANTIGRAVITY')
    await openMenu()

    expect(menuButton('[data-model-option="gemini-pro"]').textContent).toContain('Gemini Pro')
    expect(document.querySelector('[data-testid="launch-effort-none"]')?.textContent).toContain('Antigravity takes no effort level')
    setPreferredProvider('CLAUDE')
  })

  it('keeps the saved model selectable when the list cannot be read, and reads it again on request', async () => {
    setPreferredProvider('CODEX')
    setCodexModel('gpt-saved')
    vi.mocked(fetchCodexModels)
      .mockRejectedValueOnce(new Error('codex is not answering'))
      .mockResolvedValueOnce([{ model: 'gpt-next', displayName: 'GPT Next', supportedReasoningEfforts: [] }])
    await openMenu()

    expect(document.querySelector('[data-testid="launch-models-problem"]')?.textContent).toContain('Couldn’t read Codex’s models')
    expect(menuButton('[data-model-option="gpt-saved"]').getAttribute('aria-checked')).toBe('true')

    menuButton('[data-testid="launch-models-retry"]').click()
    await flushPromises()

    expect(document.querySelector('[data-testid="launch-models-problem"]')).toBeNull()
    expect(menuButton('[data-model-option="gpt-next"]').textContent).toContain('GPT Next')
    expect(codexPreferences().model).toBe('gpt-saved')
    setPreferredProvider('CLAUDE')
  })
})
