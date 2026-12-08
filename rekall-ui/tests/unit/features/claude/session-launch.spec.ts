import { computed } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { preferredModel, setPreferredEffort, setPreferredModel, setPreferredSessionKind, setSkipsPermissions } from '@/common/config/claude-launch'
import {
  antigravityPreferences,
  codexPreferences,
  launchChoices,
  setAntigravityModel,
  setCodexBypass,
  setCodexEffort,
  setCodexModel,
  setPreferredProvider
} from '@/common/config/session-launch'
import { installStorage } from '../../support/memoryStorage'

describe('session provider choices', () => {
  beforeEach(installStorage)

  it('carries a saved catalog model into the launch choices', () => {
    setPreferredModel('claude-example-7[1m]')
    setPreferredEffort('high')

    expect(launchChoices('CLAUDE')).toMatchObject({ model: 'claude-example-7[1m]', effort: 'high' })
  })

  it('uses the existing Claude defaults and keeps independent Codex preferences', () => {
    setPreferredModel('sonnet')
    setPreferredEffort('high')
    setPreferredSessionKind('chat')
    setSkipsPermissions(true)
    expect(launchChoices()).toEqual({ provider: 'CLAUDE', model: 'sonnet', effort: 'high', kind: 'CHAT', skipPermissions: true })

    setPreferredProvider('CODEX')
    expect(launchChoices()).toEqual({ provider: 'CODEX', model: 'default', effort: 'default', kind: 'CHAT', skipPermissions: false })
    setCodexModel('gpt-test')
    setCodexEffort('xhigh')
    setCodexBypass(true)
    expect(launchChoices('CLAUDE')).toEqual({ provider: 'CLAUDE', model: 'sonnet', effort: 'high', kind: 'CHAT', skipPermissions: true })
    setPreferredProvider('CLAUDE')
    setSkipsPermissions(false)
    expect(launchChoices()).toEqual({ provider: 'CLAUDE', model: 'sonnet', effort: 'high', kind: 'CHAT', skipPermissions: false })

    setPreferredProvider('CODEX')
    expect(launchChoices()).toEqual({ provider: 'CODEX', model: 'gpt-test', effort: 'xhigh', kind: 'CHAT', skipPermissions: true })
  })

  it('lets a view showing a model or an effort follow a save made in another one', () => {
    const claudeModel = computed(preferredModel)
    const codexEffort = computed(() => codexPreferences().effort)
    const antigravityModel = computed(() => antigravityPreferences().model)
    expect([claudeModel.value, codexEffort.value, antigravityModel.value]).toEqual(['default', 'default', 'default'])

    setPreferredModel('opus')
    setCodexEffort('high')
    setAntigravityModel('gemini-pro')

    expect([claudeModel.value, codexEffort.value, antigravityModel.value]).toEqual(['opus', 'high', 'gemini-pro'])
  })
})
