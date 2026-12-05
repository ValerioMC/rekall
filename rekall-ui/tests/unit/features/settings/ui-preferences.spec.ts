import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { installStorage } from '../../support/memoryStorage'
import { DEFAULT_UI_PREFERENCES, loadUiPreferences } from '@/common/config/ui-preferences'
import { usePreferenceEffects } from '@/features/settings/composables/usePreferenceEffects'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'

const KEY = 'rekall.ui.preferences'

const EffectsHost = defineComponent({
  setup() {
    usePreferenceEffects()
    return () => null
  }
})

describe('the stored UI preferences', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
  })

  it('start from the defaults when nothing is stored', () => {
    expect(loadUiPreferences()).toEqual(DEFAULT_UI_PREFERENCES)
  })

  it('keep a valid choice and fall back on a value they do not know', () => {
    window.localStorage.setItem(KEY, JSON.stringify({ motion: 'reduced', scale: 33, reviewAutoAdvance: 'yes', workdayGoalHours: 40, usageWarningPercent: 70 }))

    expect(loadUiPreferences()).toEqual({
      ...DEFAULT_UI_PREFERENCES,
      motion: 'reduced',
      scale: 100,
      reviewAutoAdvance: true,
      workdayGoalHours: 16,
      usageWarningPercent: 70
    })
  })

  it('keep the width of the task page, and fall back on one they do not know', () => {
    window.localStorage.setItem(KEY, JSON.stringify({ taskWidth: 'wide' }))
    expect(loadUiPreferences().taskWidth).toBe('wide')

    window.localStorage.setItem(KEY, JSON.stringify({ taskWidth: 'huge' }))
    expect(loadUiPreferences().taskWidth).toBe('wide')
  })

  it('keep whether the properties bar of the task page is folded', () => {
    window.localStorage.setItem(KEY, JSON.stringify({ taskRailCollapsed: true }))
    expect(loadUiPreferences().taskRailCollapsed).toBe(true)

    window.localStorage.setItem(KEY, JSON.stringify({ taskRailCollapsed: 'yes' }))
    expect(loadUiPreferences().taskRailCollapsed).toBe(false)
  })

  it('fold the properties bar on the Plan tab unless told otherwise', () => {
    expect(loadUiPreferences().planRailCollapsed).toBe(true)

    window.localStorage.setItem(KEY, JSON.stringify({ planRailCollapsed: false }))
    expect(loadUiPreferences().planRailCollapsed).toBe(false)
  })

  it('survive unreadable storage', () => {
    window.localStorage.setItem(KEY, '{broken')

    expect(loadUiPreferences()).toEqual(DEFAULT_UI_PREFERENCES)
  })

  it('are written when the store changes, and a goal outside its range is held to it', async () => {
    const preferences = usePreferencesStore()
    preferences.motion = 'reduced'
    preferences.taskWidth = 'narrow'
    preferences.setWorkdayGoal(0)
    preferences.setUsageWarning(120)
    await nextTick()

    expect(JSON.parse(window.localStorage.getItem(KEY)!)).toMatchObject({ motion: 'reduced', taskWidth: 'narrow', workdayGoalHours: 1, usageWarningPercent: 100 })
  })

  it('applies Reduced motion and text scale to the document synchronously when changed', () => {
    const wrapper = mount(EffectsHost)
    const preferences = usePreferencesStore()

    expect(document.documentElement.dataset.motion).toBe('full')

    preferences.motion = 'reduced'
    expect(document.documentElement.dataset.motion).toBe('reduced')

    preferences.scale = 110
    expect(document.documentElement.style.fontSize).toBe('110%')

    wrapper.unmount()
    delete document.documentElement.dataset.motion
    document.documentElement.style.fontSize = ''
  })

  it('reduces motion when the system asks for it, while the setting stays Full motion, and follows the system as it changes', () => {
    let listener: (event: MediaQueryListEvent) => void = () => undefined
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: (_type: string, next: (event: MediaQueryListEvent) => void) => { listener = next },
      removeEventListener: () => undefined
    }))
    const wrapper = mount(EffectsHost)

    expect(usePreferencesStore().motion).toBe('full')
    expect(document.documentElement.dataset.motion).toBe('reduced')

    listener({ matches: false } as MediaQueryListEvent)
    expect(document.documentElement.dataset.motion).toBe('full')

    wrapper.unmount()
    vi.unstubAllGlobals()
    delete document.documentElement.dataset.motion
    document.documentElement.style.fontSize = ''
  })
})
