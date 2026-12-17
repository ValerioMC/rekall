import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { ApiError } from '@/api/client'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import { fetchVoiceOptions } from '@/features/voice/api/voice.api'
import { readVoiceSelection, saveVoiceSelection } from '@/features/voice/lib/voice-storage'
import {
  DEFAULT_VOICE_LANGUAGE_OPTIONS,
  pickPreferredEffort,
  type VoiceLanguage,
  type VoiceOptions,
  type VoiceSelection
} from '@/features/voice/model/voice'

export const useVoiceSettingsStore = defineStore('voiceSettings', () => {
  const selection = ref<VoiceSelection>(readVoiceSelection())
  const options = ref<VoiceOptions | null>(null)
  const loading = ref(false)
  const loadError = ref<string | null>(null)

  let requestSeq = 0
  let activeController: AbortController | null = null

  const isConfigured = computed(() => selection.value.provider !== null)
  const languages = computed(() =>
    options.value && options.value.languages.length > 0
      ? options.value.languages
      : DEFAULT_VOICE_LANGUAGE_OPTIONS
  )
  const selectionKey = computed(() =>
    [
      selection.value.provider ?? '',
      selection.value.model ?? '',
      selection.value.effort ?? '',
      selection.value.language
    ].join('|')
  )

  function persist(next: VoiceSelection): void {
    selection.value = next
    saveVoiceSelection(next)
  }

  function abortPending(): void {
    if (activeController) {
      activeController.abort()
      activeController = null
    }
  }

  async function loadOptionsFor(
    provider: SessionProvider,
    requestedModel: string | null,
    preserveCurrentEffort: boolean
  ): Promise<void> {
    abortPending()
    const seq = ++requestSeq
    const controller = new AbortController()
    activeController = controller
    loading.value = true
    loadError.value = null

    try {
      const data = await fetchVoiceOptions(provider, requestedModel, controller.signal)
      if (seq !== requestSeq || selection.value.provider !== provider) return
      if (requestedModel !== null && selection.value.model !== null && selection.value.model !== requestedModel) {
        return
      }

      options.value = data
      const resolvedModel =
        data.selectedModel ??
        (selection.value.model && data.models.some((item) => item.id === selection.value.model)
          ? selection.value.model
          : data.models[0]?.id ?? null)

      const resolvedEffort = pickPreferredEffort(
        data.efforts,
        preserveCurrentEffort ? selection.value.effort : null,
        data.defaultEffort
      )

      if (resolvedModel !== selection.value.model || resolvedEffort !== selection.value.effort) {
        persist({
          ...selection.value,
          model: resolvedModel,
          effort: resolvedEffort
        })
      }
    } catch (failure: unknown) {
      if (seq !== requestSeq || selection.value.provider !== provider) return
      if (failure instanceof DOMException && failure.name === 'AbortError') return
      options.value = null
      loadError.value =
        failure instanceof ApiError
          ? failure.message
          : failure instanceof Error
            ? failure.message
            : 'Could not load voice options.'
    } finally {
      if (seq === requestSeq) {
        loading.value = false
        if (activeController === controller) activeController = null
      }
    }
  }

  async function loadOptions(): Promise<void> {
    const provider = selection.value.provider
    if (!provider) {
      abortPending()
      options.value = null
      loadError.value = null
      loading.value = false
      return
    }
    await loadOptionsFor(provider, selection.value.model, true)
  }

  async function selectProvider(provider: SessionProvider): Promise<void> {
    if (selection.value.provider === provider && options.value?.provider === provider) return
    options.value = null
    loadError.value = null
    persist({
      provider,
      model: null,
      effort: null,
      language: selection.value.language
    })
    await loadOptionsFor(provider, null, false)
  }

  async function selectModel(model: string): Promise<void> {
    const provider = selection.value.provider
    if (!provider) return
    const normalized = model.trim() || null
    persist({
      ...selection.value,
      model: normalized
    })
    await loadOptionsFor(provider, normalized, true)
  }

  function selectEffort(effort: string): void {
    if (!selection.value.provider) return
    const normalized = effort.trim() || null
    persist({
      ...selection.value,
      effort: normalized
    })
  }

  function selectLanguage(language: VoiceLanguage): void {
    persist({
      ...selection.value,
      language
    })
  }

  function refreshFromStorage(): void {
    selection.value = readVoiceSelection()
  }

  return {
    selection,
    options,
    loading,
    loadError,
    isConfigured,
    languages,
    selectionKey,
    loadOptions,
    selectProvider,
    selectModel,
    selectEffort,
    selectLanguage,
    refreshFromStorage
  }
})
