import { shallowRef } from 'vue'
import { preferredEffort, preferredLaunchKind, preferredModel, skipsPermissions } from '@/common/config/claude-launch'
import { readLaunchChoice, saveLaunchChoice } from '@/common/config/launch-storage'
import { SESSION_PROVIDERS, type SessionProvider } from '@/features/claude/model/session-provider'
import type { SessionKind } from '@/features/claude/model/terminal'

const PROVIDER_KEY = 'rekall.session.provider'
const providerPreference = shallowRef<{ provider: SessionProvider; saved: boolean }>()
let lastStoredProvider: SessionProvider = 'CLAUDE'
const CODEX_MODEL_KEY = 'rekall.codex.model'
const CODEX_EFFORT_KEY = 'rekall.codex.effort'
const CODEX_BYPASS_KEY = 'rekall.codex.bypass'
const ANTIGRAVITY_MODEL_KEY = 'rekall.antigravity.model'
const ANTIGRAVITY_SKIP_KEY = 'rekall.antigravity.skip-permissions'

export interface LaunchChoices {
  readonly skipPermissions: boolean
  readonly provider: SessionProvider
  readonly model: string
  readonly effort: string
  readonly kind: SessionKind
}

interface CodexPreferences {
  readonly model: string
  readonly effort: string
  readonly skipPermissions: boolean
}

interface AntigravityPreferences {
  readonly model: string
  readonly skipPermissions: boolean
}

export function preferredProvider(): SessionProvider {
  const preference = providerPreference.value
  if (preference && !preference.saved) return preference.provider
  const stored = readLaunchChoice(PROVIDER_KEY)
  if (stored === undefined) return lastStoredProvider
  lastStoredProvider = SESSION_PROVIDERS.find((provider) => provider === stored) ?? 'CLAUDE'
  return lastStoredProvider
}

export function setPreferredProvider(value: SessionProvider): void {
  const saved = saveLaunchChoice(PROVIDER_KEY, value)
  lastStoredProvider = value
  providerPreference.value = { provider: value, saved }
}

export function codexPreferences(): CodexPreferences {
  return {
    model: readLaunchChoice(CODEX_MODEL_KEY) ?? 'default',
    effort: readLaunchChoice(CODEX_EFFORT_KEY) ?? 'default',
    skipPermissions: readLaunchChoice(CODEX_BYPASS_KEY) === 'true'
  }
}

export function setCodexModel(model: string): void {
  saveLaunchChoice(CODEX_MODEL_KEY, model)
}

export function setCodexEffort(effort: string): void {
  saveLaunchChoice(CODEX_EFFORT_KEY, effort)
}

export function setCodexBypass(enabled: boolean): void {
  saveLaunchChoice(CODEX_BYPASS_KEY, String(enabled))
}

export function antigravityPreferences(): AntigravityPreferences {
  return {
    model: readLaunchChoice(ANTIGRAVITY_MODEL_KEY) ?? 'default',
    skipPermissions: readLaunchChoice(ANTIGRAVITY_SKIP_KEY) === 'true'
  }
}

export function setAntigravityModel(model: string): void {
  saveLaunchChoice(ANTIGRAVITY_MODEL_KEY, model)
}

export function setAntigravitySkipPermissions(enabled: boolean): void {
  saveLaunchChoice(ANTIGRAVITY_SKIP_KEY, String(enabled))
}

export function launchChoices(provider = preferredProvider()): LaunchChoices {
  if (provider === 'CODEX') {
    return { ...codexPreferences(), provider, kind: preferredLaunchKind() }
  }
  if (provider === 'ANTIGRAVITY') {
    return { ...antigravityPreferences(), effort: 'default', provider, kind: preferredLaunchKind() }
  }
  return {
    provider,
    skipPermissions: skipsPermissions(),
    model: preferredModel(),
    effort: preferredEffort(),
    kind: preferredLaunchKind()
  }
}
