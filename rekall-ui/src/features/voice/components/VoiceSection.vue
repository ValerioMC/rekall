<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppSelect, { type SelectOption } from '@/components/ui/AppSelect.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import FormRow from '@/components/ui/FormRow.vue'
import ProviderField from '@/features/settings/components/ProviderField.vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import {
  SESSION_PROVIDERS,
  SESSION_PROVIDER_LABEL,
  type SessionProvider
} from '@/features/claude/model/session-provider'
import { useSettingFeedback } from '@/features/settings/composables/useSettingFeedback'
import { voiceLanguageOptionLabel, type VoiceLanguage } from '@/features/voice/model/voice'
import { useVoiceSettingsStore } from '@/features/voice/store/voiceSettings.store'

const voiceStore = useVoiceSettingsStore()
const { selection, options, loading, loadError, languages } = storeToRefs(voiceStore)
const { message, announce } = useSettingFeedback()

const selectedProvider = computed(() => selection.value.provider)
const providerLabel = computed(() => (selectedProvider.value ? SESSION_PROVIDER_LABEL[selectedProvider.value] : ''))
const isDirectAudio = computed(() => options.value?.mode === 'direct_audio')

const modelOptions = computed<SelectOption[]>(() =>
  (options.value?.models ?? []).map((item) => ({
    value: item.id,
    label: item.displayName
  }))
)

const effortOptions = computed<SelectOption[]>(() =>
  (options.value?.efforts ?? []).map((item) => ({
    value: item.id,
    label: item.id.toLowerCase() === 'low' ? `${item.label} (recommended)` : item.label
  }))
)

const languageOptions = computed<SelectOption[]>(() =>
  languages.value.map((item) => ({
    value: item.code,
    label: voiceLanguageOptionLabel(item)
  }))
)

const showEffortControl = computed(
  () => Boolean(selectedProvider.value && options.value && options.value.efforts.length > 0)
)

const statusBadge = computed<{ tone: 'neutral' | 'safe' | 'warn' | 'danger'; label: string }>(() => {
  if (!selectedProvider.value) {
    return { tone: 'neutral', label: 'Not configured' }
  }
  if (loading.value) {
    return { tone: 'neutral', label: 'Checking…' }
  }
  if (loadError.value) {
    return { tone: 'danger', label: 'Unavailable' }
  }
  if (options.value && !options.value.available) {
    return options.value.unavailableReason === 'local_prerequisite_missing'
      ? { tone: 'warn', label: 'Local prerequisite missing' }
      : { tone: 'warn', label: 'CLI unavailable' }
  }
  return { tone: 'safe', label: 'Ready' }
})

async function chooseProvider(provider: SessionProvider): Promise<void> {
  if (selectedProvider.value === provider) return
  await voiceStore.selectProvider(provider)
  announce('Saved')
}

async function chooseModel(model: string): Promise<void> {
  if (!model || selection.value.model === model) return
  await voiceStore.selectModel(model)
  announce('Saved')
}

function chooseEffort(effort: string): void {
  if (!effort || selection.value.effort === effort) return
  voiceStore.selectEffort(effort)
  announce('Saved')
}

function chooseLanguage(language: string): void {
  const next = language as VoiceLanguage
  if (selection.value.language === next) return
  voiceStore.selectLanguage(next)
  announce('Saved')
}

function retryLoad(): void {
  void voiceStore.loadOptions()
}

onMounted(() => {
  if (selectedProvider.value) {
    void voiceStore.loadOptions()
  }
})
</script>

<template>
  <FormPanel
    title="Voice dictation"
    description="Configure provider, model, reasoning effort, and language for dictating into task fields."
    aria-label="Voice dictation settings"
    data-testid="voice-settings"
  >
    <template #status>
      <div class="flex items-center gap-2.5">
        <Transition name="fade-quick" @leave="(_element, done) => done()">
          <span
            v-if="message"
            class="text-caption text-safe"
            role="status"
            aria-live="polite"
            data-testid="voice-feedback"
          >
            {{ message }}
          </span>
        </Transition>
        <AppBadge :tone="statusBadge.tone" dot data-testid="voice-status-badge">
          {{ statusBadge.label }}
        </AppBadge>
      </div>
    </template>

    <FormRow
      label="Provider"
      hint="Uses an account already configured in Rekall. No silent fallback between providers."
    >
      <div
        class="inline-flex flex-wrap gap-1.5"
        role="radiogroup"
        aria-label="Voice provider"
        data-testid="voice-provider-group"
      >
        <button
          v-for="provider in SESSION_PROVIDERS"
          :key="provider"
          type="button"
          role="radio"
          :aria-checked="selectedProvider === provider"
          :data-testid="`voice-provider-${provider}`"
          class="focus-ring inline-flex h-(--spacing-control) cursor-pointer items-center gap-2 rounded-control border px-3 text-body font-medium transition-[background-color,border-color,color] duration-(--motion-quick) ease-(--ease-move)"
          :class="
            selectedProvider === provider
              ? 'border-accent/55 bg-accent-soft text-text'
              : 'border-border bg-surface-raised text-text-muted hover:border-border-strong hover:bg-surface-hover hover:text-text'
          "
          @click="chooseProvider(provider)"
        >
          <SessionProviderMark :provider="provider" :size="15" />
          <span>{{ SESSION_PROVIDER_LABEL[provider] }}</span>
        </button>
      </div>
    </FormRow>

    <div v-if="selectedProvider && loading" class="border-t border-border px-5 py-3.5" data-testid="voice-loading">
      <div class="skeleton h-16 rounded-control" aria-hidden="true" />
    </div>

    <template v-else-if="selectedProvider && options">
      <ProviderField v-if="modelOptions.length > 0" label="Model" field-id="voice-model-select">
        <template #control="{ describedBy }">
          <AppSelect
            id="voice-model-select"
            :model-value="selection.model"
            :options="modelOptions"
            :described-by="describedBy"
            data-testid="voice-model-select"
            @update:model-value="chooseModel"
          />
        </template>
        <p>
          {{
            isDirectAudio
              ? 'Verified audio-capable models exposed by your Antigravity account.'
              : 'Model used on Stop only for punctuation and capitalization on the local transcript.'
          }}
        </p>
      </ProviderField>

      <ProviderField v-if="showEffortControl" label="Reasoning effort" field-id="voice-effort-select">
        <template #control="{ describedBy }">
          <AppSelect
            id="voice-effort-select"
            :model-value="selection.effort"
            :options="effortOptions"
            :described-by="describedBy"
            data-testid="voice-effort-select"
            @update:model-value="chooseEffort"
          />
        </template>
        <p>For transcribing or refining speech, <strong class="font-medium text-text">Low</strong> keeps latency low.</p>
      </ProviderField>
    </template>

    <ProviderField label="Language" field-id="voice-language-select">
      <template #control="{ describedBy }">
        <AppSelect
          id="voice-language-select"
          :model-value="selection.language"
          :options="languageOptions"
          :described-by="describedBy"
          data-testid="voice-language-select"
          @update:model-value="chooseLanguage"
        />
      </template>
      <p>
        With <strong class="font-medium text-text">Auto</strong>, the language detected on the first segment stays locked for the whole dictation. Never translates.
      </p>
    </ProviderField>

    <div v-if="!selectedProvider" class="border-t border-border px-5 py-4" role="status" data-testid="voice-unconfigured-notice">
      <div class="rounded-control border border-border bg-canvas px-4 py-3">
        <p class="text-body font-medium text-text">Choose a provider to enable voice dictation</p>
        <p class="mt-1 text-small leading-relaxed text-text-muted">
          This preference applies only to dictation and stays independent from the provider, model, and permissions used for regular sessions.
        </p>
      </div>
    </div>

    <div v-else-if="loadError" class="border-t border-border px-5 py-4" role="alert" data-testid="voice-error-notice">
      <div class="rounded-control border border-danger/35 bg-danger-soft px-4 py-3">
        <p class="text-body font-medium text-danger">Could not load {{ providerLabel }} voice options</p>
        <p class="mt-1 text-small leading-relaxed text-text-muted">{{ loadError }}</p>
        <div class="mt-3">
          <AppButton size="sm" variant="secondary" data-testid="voice-retry" @click="retryLoad">Retry</AppButton>
        </div>
      </div>
    </div>

    <div
      v-else-if="options && !options.available"
      class="border-t border-border px-5 py-4"
      role="status"
      data-testid="voice-unavailable-notice"
      :data-reason="options.unavailableReason ?? 'unknown'"
    >
      <div class="rounded-control border border-warn/35 bg-warn-soft px-4 py-3">
        <template v-if="options.unavailableReason === 'local_prerequisite_missing'">
          <p class="text-body font-medium text-warn">Local whisper-cli or model missing</p>
          <p class="mt-1 text-small leading-relaxed text-text-muted">
            {{ options.unavailableMessage ?? `${providerLabel} refines text transcribed locally. Install whisper-cli and place a GGML model in the voice folder.` }}
          </p>
          <div
            v-if="options.localAsr"
            class="mt-2.5 rounded-control border border-border bg-canvas px-3 py-2 font-mono text-caption text-text-muted"
            data-testid="voice-local-asr-hint"
          >
            <p class="break-all">{{ options.localAsr.installHint }}</p>
            <p class="mt-1 break-all text-text-subtle">Model folder: {{ options.localAsr.expectedModelDir }}</p>
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <AppButton size="sm" variant="secondary" data-testid="voice-retry" @click="retryLoad">Check again</AppButton>
          </div>
        </template>

        <template v-else>
          <p class="text-body font-medium text-warn">{{ providerLabel }} account or CLI unavailable</p>
          <p class="mt-1 text-small leading-relaxed text-text-muted">
            {{ options.unavailableMessage ?? `Configure ${providerLabel} in Settings → Sessions or choose another voice provider.` }}
          </p>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <RouterLink
              to="/settings/sessions"
              class="focus-ring inline-flex h-7 items-center rounded-control border border-border bg-surface-raised px-3 text-small font-medium text-text hover:border-border-strong hover:bg-surface-hover"
              data-testid="voice-open-sessions"
            >
              Open Settings → Sessions
            </RouterLink>
            <AppButton size="sm" variant="quiet" data-testid="voice-retry" @click="retryLoad">Retry</AppButton>
          </div>
        </template>
      </div>
    </div>

    <div v-if="selectedProvider && options" class="border-t border-border px-5 py-4" data-testid="voice-pipeline-info">
      <div class="rounded-control border border-border bg-canvas px-4 py-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-small font-medium text-text">
            {{
              isDirectAudio
                ? 'Audio path: direct audio (Antigravity ACP)'
                : 'Audio path: local transcription + text refinement'
            }}
          </p>
          <AppBadge tone="neutral">
            {{ isDirectAudio ? 'Direct audio · isolated session' : 'Text only to provider' }}
          </AppBadge>
        </div>

        <div class="mt-2.5 flex flex-wrap items-center gap-1.5 text-caption text-text-muted">
          <span class="rounded-key border border-border bg-surface px-2 py-0.5 text-text">Microphone (WAV 16 kHz)</span>
          <span class="text-text-subtle" aria-hidden="true">→</span>
          <span class="rounded-key border border-border bg-surface px-2 py-0.5 text-text">
            {{
              isDirectAudio
                ? 'Isolated ACP session (no tools)'
                : `Local whisper-cli (${options.localAsr?.modelName ?? 'ggml-small.bin'})`
            }}
          </span>
          <span class="text-text-subtle" aria-hidden="true">→</span>
          <span class="rounded-key border border-border bg-surface px-2 py-0.5 text-text">
            {{ isDirectAudio ? 'Live text in field' : `${providerLabel} (punctuation on Stop)` }}
          </span>
        </div>

        <p class="mt-2 text-small leading-relaxed text-text-subtle">
          <template v-if="isDirectAudio">
            One warm ACP session stays open for the dictation with no MCP tools, hooks, or repository access: each segment is transcribed directly in the active language.
          </template>
          <template v-else>
            Audio never leaves your machine: <code class="font-mono text-text-muted">whisper-cli</code> transcribes segments live and, on Stop, {{ providerLabel }} receives text only to adjust punctuation and capitalization without changing words.
          </template>
        </p>
      </div>
    </div>

    <p class="border-t border-border px-5 py-3 text-small leading-relaxed text-text-subtle">
      Stored locally for this browser or desktop window. Rekall never opens a CLI in the background when the console starts.
    </p>
  </FormPanel>
</template>
