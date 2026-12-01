import { createPinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { skipsPermissions } from '@/common/config/claude-launch'
import { antigravityPreferences, launchChoices } from '@/common/config/session-launch'
import { fetchAntigravityModels } from '@/features/antigravity/api/antigravity.api'
import AntigravitySection from '@/features/settings/components/AntigravitySection.vue'
import SessionPermissionSwitch from '@/features/settings/components/SessionPermissionSwitch.vue'
import { installStorage } from '../../support/memoryStorage'

vi.mock('@/features/antigravity/api/antigravity.api', () => ({
  fetchAntigravitySetup: vi.fn().mockResolvedValue({ status: 'CONNECTED' }),
  fetchAntigravityModels: vi.fn().mockResolvedValue([
    { model: 'gemini-4-neon-high', displayName: 'Gemini 4 Neon (High)' },
    { model: 'claude-opus-5-5-high', displayName: 'Claude Opus 5.5 (High)' }
  ])
}))

describe('Antigravity session settings', () => {
  beforeEach(installStorage)

  it('uses the shared danger switch and saves Antigravity skip-permissions independently', async () => {
    const section = mount(AntigravitySection, { global: { plugins: [createPinia()] } })
    await flushPromises()

    const control = section.getComponent(SessionPermissionSwitch).get('[role="switch"]')
    expect(control.attributes('aria-checked')).toBe('false')
    await control.trigger('click')
    expect(control.attributes('aria-checked')).toBe('true')
    expect(antigravityPreferences().skipPermissions).toBe(true)
    expect(skipsPermissions()).toBe(false)

    await control.trigger('click')
    expect(control.attributes('aria-checked')).toBe('false')
    expect(antigravityPreferences().skipPermissions).toBe(false)
  })

  it('offers the Antigravity model catalog and persists the chosen model', async () => {
    const section = mount(AntigravitySection, { global: { plugins: [createPinia()] } })
    await flushPromises()

    expect(fetchAntigravityModels).toHaveBeenCalled()
    await section.get('select#antigravity-model').setValue('gemini-4-neon-high')

    expect(antigravityPreferences().model).toBe('gemini-4-neon-high')
    expect(launchChoices('ANTIGRAVITY')).toMatchObject({
      provider: 'ANTIGRAVITY',
      model: 'gemini-4-neon-high',
      effort: 'default'
    })
  })
})
