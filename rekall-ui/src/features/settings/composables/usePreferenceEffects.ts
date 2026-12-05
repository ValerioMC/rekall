import { onScopeDispose, ref, watchEffect } from 'vue'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'

const SYSTEM_REDUCED_QUERY = '(prefers-reduced-motion: reduce)'

/** Puts the motion and text scale choices on the document synchronously. `data-motion` is `reduced` when either the console setting or the system asks for it, so every style and script reads one value. */
export function usePreferenceEffects(): void {
  const preferences = usePreferencesStore()
  const systemQuery = window.matchMedia?.(SYSTEM_REDUCED_QUERY)
  const systemReduced = ref(systemQuery?.matches === true)
  const followSystem = (event: MediaQueryListEvent): void => {
    systemReduced.value = event.matches
  }
  systemQuery?.addEventListener('change', followSystem)
  onScopeDispose(() => systemQuery?.removeEventListener('change', followSystem))

  watchEffect(
    () => {
      const root = document.documentElement
      root.dataset.motion = preferences.motion === 'reduced' || systemReduced.value ? 'reduced' : 'full'
      root.style.fontSize = `${preferences.scale}%`
    },
    { flush: 'sync' }
  )
}
