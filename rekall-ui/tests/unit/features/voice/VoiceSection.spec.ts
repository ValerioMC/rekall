import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { installStorage } from '../../support/memoryStorage'
import { preferredProvider } from '@/common/config/session-launch'
import VoiceSection from '@/features/voice/components/VoiceSection.vue'
import { readVoiceSelection } from '@/features/voice/lib/voice-storage'
import type { VoiceOptions } from '@/features/voice/model/voice'

const fetchVoiceOptionsMock = vi.fn()

vi.mock('@/features/voice/api/voice.api', () => ({
  fetchVoiceOptions: (...args: unknown[]) => fetchVoiceOptionsMock(...args)
}))

const LANGUAGES = [
  { code: 'auto' as const, label: 'Auto' },
  { code: 'it' as const, label: 'Italiano' },
  { code: 'en' as const, label: 'English' },
  { code: 'es' as const, label: 'Español' },
  { code: 'fr' as const, label: 'Français' },
  { code: 'de' as const, label: 'Deutsch' },
  { code: 'pt' as const, label: 'Português' }
]

function antigravityOptions(overrides: Partial<VoiceOptions> = {}): VoiceOptions {
  return {
    provider: 'ANTIGRAVITY',
    mode: 'direct_audio',
    available: true,
    unavailableReason: null,
    unavailableMessage: null,
    models: [
      { id: 'gemini-3-flash', displayName: 'Gemini 3 Flash' },
      { id: 'gemini-3-pro', displayName: 'Gemini 3 Pro' }
    ],
    selectedModel: 'gemini-3-flash',
    efforts: [
      { id: 'low', label: 'Low' },
      { id: 'medium', label: 'Medium' },
      { id: 'high', label: 'High' }
    ],
    defaultEffort: 'low',
    languages: LANGUAGES,
    localAsr: null,
    ...overrides
  }
}

function codexOptions(overrides: Partial<VoiceOptions> = {}): VoiceOptions {
  return {
    provider: 'CODEX',
    mode: 'local_asr_with_refinement',
    available: true,
    unavailableReason: null,
    unavailableMessage: null,
    models: [
      { id: 'gpt-5.3-codex', displayName: 'GPT-5.3 Codex' },
      { id: 'gpt-5.1-codex-mini', displayName: 'GPT-5.1 Codex Mini' }
    ],
    selectedModel: 'gpt-5.3-codex',
    efforts: [
      { id: 'low', label: 'Low' },
      { id: 'high', label: 'High' }
    ],
    defaultEffort: 'low',
    languages: LANGUAGES,
    localAsr: {
      binaryFound: true,
      modelName: 'ggml-small.bin',
      expectedModelDir: '/Users/dev/.rekall/voice',
      installHint: 'brew install whisper-cpp'
    },
    ...overrides
  }
}

function claudeOptions(overrides: Partial<VoiceOptions> = {}): VoiceOptions {
  return {
    provider: 'CLAUDE',
    mode: 'local_asr_with_refinement',
    available: true,
    unavailableReason: null,
    unavailableMessage: null,
    models: [
      { id: 'claude-sonnet-4-5', displayName: 'Claude Sonnet 4.5' },
      { id: 'claude-haiku-4-5', displayName: 'Claude Haiku 4.5' }
    ],
    selectedModel: 'claude-sonnet-4-5',
    efforts: [
      { id: 'low', label: 'Low' },
      { id: 'medium', label: 'Medium' }
    ],
    defaultEffort: 'low',
    languages: LANGUAGES,
    localAsr: {
      binaryFound: true,
      modelName: 'ggml-small.bin',
      expectedModelDir: '/Users/dev/.rekall/voice',
      installHint: 'brew install whisper-cpp'
    },
    ...overrides
  }
}

async function mountVoice() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/settings/:section?', name: 'settings', component: { render: () => null } }
    ]
  })
  await router.push('/settings/voice')
  const wrapper = mount(VoiceSection, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

describe('VoiceSection', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    fetchVoiceOptionsMock.mockReset()
  })

  it('invites provider selection on first open without calling the backend', async () => {
    const wrapper = await mountVoice()

    expect(fetchVoiceOptionsMock).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="voice-unconfigured-notice"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="voice-status-badge"]').text()).toBe('Not configured')
    expect(wrapper.find('[data-testid="voice-model-select"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="voice-effort-select"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="voice-language-select"] select').element).toHaveProperty('value', 'auto')
  })

  it('supports all three providers, resets foreign model and effort on switch, and preserves language', async () => {
    fetchVoiceOptionsMock.mockImplementation(async (provider: string) => {
      if (provider === 'ANTIGRAVITY') return antigravityOptions()
      if (provider === 'CODEX') return codexOptions()
      return claudeOptions()
    })

    const wrapper = await mountVoice()

    // Select Italian before choosing a provider
    await wrapper.get('[data-testid="voice-language-select"] select').setValue('it')
    await flushPromises()
    expect(readVoiceSelection().language).toBe('it')

    // Choose Antigravity (direct audio)
    await wrapper.get('[data-testid="voice-provider-ANTIGRAVITY"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="voice-pipeline-info"]').text()).toContain('direct audio')
    expect(wrapper.get('[data-testid="voice-model-select"] select').element).toHaveProperty('value', 'gemini-3-flash')
    expect(wrapper.get('[data-testid="voice-effort-select"] select').element).toHaveProperty('value', 'low')

    // Change effort to high, then switch to Codex
    await wrapper.get('[data-testid="voice-effort-select"] select').setValue('high')
    await wrapper.get('[data-testid="voice-provider-CODEX"]').trigger('click')
    await flushPromises()

    // Codex request must not reuse Antigravity model
    expect(fetchVoiceOptionsMock).toHaveBeenCalledWith('CODEX', null, expect.any(AbortSignal))
    expect(wrapper.get('[data-testid="voice-pipeline-info"]').text()).toContain('local transcription')
    expect(wrapper.get('[data-testid="voice-model-select"] select').element).toHaveProperty('value', 'gpt-5.3-codex')
    // Effort resets to low on provider change, language stays 'it'
    expect(wrapper.get('[data-testid="voice-effort-select"] select').element).toHaveProperty('value', 'low')
    expect(readVoiceSelection()).toEqual({
      provider: 'CODEX',
      model: 'gpt-5.3-codex',
      effort: 'low',
      language: 'it'
    })
    // Ordinary session provider preference stays untouched
    expect(preferredProvider()).toBe('CLAUDE')

    // Switch to Claude Code
    await wrapper.get('[data-testid="voice-provider-CLAUDE"]').trigger('click')
    await flushPromises()
    expect(readVoiceSelection().provider).toBe('CLAUDE')
    expect(readVoiceSelection().model).toBe('claude-sonnet-4-5')
    expect(readVoiceSelection().language).toBe('it')
  })

  it('shows effort only when the selected model declares efforts and defaults to Low', async () => {
    fetchVoiceOptionsMock.mockImplementation(async (_provider: string, model: string | null) => {
      if (model === 'claude-haiku-4-5') {
        return claudeOptions({
          selectedModel: 'claude-haiku-4-5',
          efforts: [],
          defaultEffort: null
        })
      }
      return claudeOptions()
    })

    const wrapper = await mountVoice()
    await wrapper.get('[data-testid="voice-provider-CLAUDE"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="voice-effort-select"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="voice-effort-select"] select').element).toHaveProperty('value', 'low')

    await wrapper.get('[data-testid="voice-model-select"] select').setValue('claude-haiku-4-5')
    await flushPromises()

    expect(wrapper.find('[data-testid="voice-effort-select"]').exists()).toBe(false)
    expect(readVoiceSelection().effort).toBeNull()
  })

  it('discards stale responses when switching providers quickly', async () => {
    let resolveSlow!: (value: VoiceOptions) => void
    const slowPromise = new Promise<VoiceOptions>((resolve) => {
      resolveSlow = resolve
    })

    fetchVoiceOptionsMock.mockImplementation((provider: string) => {
      if (provider === 'CLAUDE') return slowPromise
      return Promise.resolve(antigravityOptions())
    })

    const wrapper = await mountVoice()
    await wrapper.get('[data-testid="voice-provider-CLAUDE"]').trigger('click')
    await wrapper.get('[data-testid="voice-provider-ANTIGRAVITY"]').trigger('click')
    await flushPromises()

    // Now resolve the earlier Claude request late
    resolveSlow(claudeOptions())
    await flushPromises()

    expect(readVoiceSelection().provider).toBe('ANTIGRAVITY')
    expect(readVoiceSelection().model).toBe('gemini-3-flash')
    expect(wrapper.get('[data-testid="voice-pipeline-info"]').text()).toContain('direct audio')
  })

  it('distinguishes account unavailability from missing local whisper prerequisites', async () => {
    fetchVoiceOptionsMock.mockImplementation(async (provider: string) => {
      if (provider === 'ANTIGRAVITY') {
        return antigravityOptions({
          available: false,
          unavailableReason: 'account_unavailable',
          unavailableMessage: 'Antigravity CLI (agy) was not found.',
          models: [],
          selectedModel: null,
          efforts: [],
          defaultEffort: null
        })
      }
      return codexOptions({
        available: false,
        unavailableReason: 'local_prerequisite_missing',
        unavailableMessage: 'Local whisper-cli was not found in PATH.',
        localAsr: {
          binaryFound: false,
          modelName: null,
          expectedModelDir: '/Users/dev/.rekall/voice',
          installHint: 'brew install whisper-cpp'
        }
      })
    })

    const wrapper = await mountVoice()
    await wrapper.get('[data-testid="voice-provider-ANTIGRAVITY"]').trigger('click')
    await flushPromises()

    const accountNotice = wrapper.get('[data-testid="voice-unavailable-notice"]')
    expect(accountNotice.attributes('data-reason')).toBe('account_unavailable')
    expect(accountNotice.text()).toContain('Antigravity CLI (agy) was not found.')
    expect(accountNotice.find('[data-testid="voice-open-sessions"]').attributes('href')).toBe('/settings/sessions')

    await wrapper.get('[data-testid="voice-provider-CODEX"]').trigger('click')
    await flushPromises()

    const localNotice = wrapper.get('[data-testid="voice-unavailable-notice"]')
    expect(localNotice.attributes('data-reason')).toBe('local_prerequisite_missing')
    expect(localNotice.text()).toContain('Local whisper-cli was not found in PATH.')
    expect(localNotice.get('[data-testid="voice-local-asr-hint"]').text()).toContain('brew install whisper-cpp')
    expect(localNotice.get('[data-testid="voice-local-asr-hint"]').text()).toContain('/Users/dev/.rekall/voice')
  })
})
