<script setup lang="ts">
import { computed, getCurrentInstance } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import {
  useVoiceDictation,
  type VoiceDictationController
} from '@/features/voice/composables/useVoiceDictation'
import type { DictationJoinMode } from '@/features/voice/lib/dictation-text'
import type { VoiceRecorderFactory } from '@/features/voice/lib/voice-recorder'

const props = withDefaults(
  defineProps<{
    /** Shared controller when the host places the trigger button and status strip separately. */
    dictation?: VoiceDictationController
    /** Standalone text binding when no external controller is passed. */
    modelValue?: string
    joinMode?: DictationJoinMode
    contextKey?: string
    compact?: boolean
    /** Which part(s) of the control to render: button, strip, or both. */
    part?: 'both' | 'button' | 'strip'
    /** Adds card framing to the status strip when placed outside a field container. */
    standaloneStrip?: boolean
    stripClass?: string
    createRecorder?: VoiceRecorderFactory
    isSupported?: () => boolean
  }>(),
  {
    dictation: undefined,
    modelValue: '',
    joinMode: 'space',
    contextKey: undefined,
    compact: false,
    part: 'both',
    standaloneStrip: false,
    stripClass: '',
    createRecorder: undefined,
    isSupported: undefined
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  committed: []
}>()

const internal = props.dictation
  ? null
  : useVoiceDictation({
      getText: () => props.modelValue,
      setText: (value) => emit('update:modelValue', value),
      joinMode: props.joinMode,
      contextKey: props.contextKey !== undefined ? () => props.contextKey ?? '' : undefined,
      onTextCommitted: () => emit('committed'),
      createRecorder: props.createRecorder,
      isSupported: props.isSupported
    })

const ctrl = computed(() => props.dictation ?? internal!)

const showButton = computed(() => props.part === 'both' || props.part === 'button')
const showStrip = computed(
  () => (props.part === 'both' || props.part === 'strip') && ctrl.value.phase.value !== 'idle'
)

const buttonLabel = computed(() => {
  const phase = ctrl.value.phase.value
  if (phase === 'listening') return 'Stop dictation'
  if (phase === 'refining') return 'Refining dictation…'
  if (phase === 'requesting_permission') return 'Requesting microphone…'
  return 'Dictate'
})

const elapsedFormatted = computed(() => {
  const total = ctrl.value.elapsedSeconds.value
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
})

const levelBars = computed(() => {
  const level = ctrl.value.audioLevel.value
  const weights = [0.45, 0.85, 1, 0.72, 0.5]
  return weights.map((weight) => {
    const scaled = Math.max(0.22, Math.min(1, level * weight + 0.18))
    return `${Math.round(scaled * 100)}%`
  })
})

const instance = getCurrentInstance()

function openVoiceSettings(): void {
  const router = instance?.appContext.config.globalProperties.$router as
    | { push: (to: string) => Promise<unknown> }
    | undefined
  if (router) {
    void router.push('/settings/voice')
  } else if (typeof window !== 'undefined') {
    window.location.assign('/settings/voice')
  }
}
</script>

<template>
  <button
    v-if="showButton"
    type="button"
    class="focus-ring inline-flex h-(--spacing-control) shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-control border text-small font-medium transition-[background-color,border-color,color] duration-(--motion-quick) ease-(--ease-move)"
    :class="[
      compact ? 'w-(--spacing-control) px-0' : 'px-2.5',
      ctrl.isActive.value
        ? 'border-session/60 bg-session/15 text-session-strong'
        : ctrl.phase.value === 'error' && ctrl.errorKind.value === 'permission_denied'
          ? 'border-danger/45 bg-danger-soft text-danger'
          : ctrl.phase.value === 'unconfigured' || ctrl.phase.value === 'notice' || ctrl.errorKind.value === 'prerequisite_missing'
            ? 'border-warn/45 bg-warn-soft text-warn'
            : 'border-border bg-surface-raised text-text-muted hover:border-border-strong hover:bg-surface-hover hover:text-text'
    ]"
    :aria-pressed="ctrl.isActive.value"
    :aria-label="buttonLabel"
    :title="buttonLabel"
    :disabled="ctrl.phase.value === 'refining' || ctrl.phase.value === 'requesting_permission'"
    data-testid="voice-mic-button"
    @click="ctrl.toggle()"
  >
    <svg class="size-3.5 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.5" y="1.75" width="5" height="8" rx="2.5" stroke="currentColor" stroke-width="1.4" />
      <path
        d="M3.25 7.5a4.75 4.75 0 0 0 9.5 0M8 12.25v2M5.75 14.25h4.5"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
      />
    </svg>
    <span v-if="!compact">{{ ctrl.phase.value === 'listening' ? 'Listening' : 'Dictate' }}</span>
  </button>

  <div
    v-if="showStrip"
    class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2 text-small"
    :class="[
      standaloneStrip ? 'mt-2 rounded-control border' : 'border-t',
      stripClass,
      ctrl.isActive.value
        ? 'border-session/35 bg-surface'
        : ctrl.phase.value === 'error' && ctrl.errorKind.value !== 'prerequisite_missing'
          ? 'border-danger/35 bg-danger-soft'
          : 'border-warn/35 bg-warn-soft'
    ]"
    :role="ctrl.phase.value === 'error' ? 'alert' : 'status'"
    aria-live="polite"
    :data-phase="ctrl.phase.value"
    data-testid="voice-dictation-strip"
  >
    <div class="flex min-w-0 flex-wrap items-center gap-2">
      <template v-if="ctrl.phase.value === 'unconfigured'">
        <span class="text-warn" aria-hidden="true">!</span>
        <span class="text-text">No voice provider configured.</span>
        <a
          href="/settings/voice"
          class="focus-ring rounded-key font-medium text-accent underline underline-offset-2 hover:text-accent-strong"
          data-testid="voice-settings-link"
          @click.prevent="openVoiceSettings"
        >
          Open Settings → Voice
        </a>
      </template>

      <template v-else-if="ctrl.phase.value === 'requesting_permission'">
        <span class="voice-spin-ring size-3.5 shrink-0 rounded-full border-2 border-session/35 border-t-session" aria-hidden="true" />
        <span class="font-medium text-text">Requesting microphone permission…</span>
        <span class="text-caption text-text-subtle">Confirm access in the system prompt.</span>
      </template>

      <template v-else-if="ctrl.phase.value === 'listening'">
        <span class="voice-live-orb size-2 shrink-0 rounded-full bg-session" aria-hidden="true" />
        <span class="font-medium text-text">Listening</span>
        <span class="inline-flex h-3.5 items-end gap-0.5" aria-hidden="true" data-testid="voice-level-meter">
          <span
            v-for="(height, idx) in levelBars"
            :key="idx"
            class="voice-level-bar w-0.5 rounded-full bg-session"
            :style="{ height }"
          />
        </span>
        <span
          class="rounded-key border border-border bg-surface-raised px-1.5 py-0.5 font-mono text-micro text-text-muted"
          title="Active dictation language"
          data-testid="voice-language-badge"
        >
          {{ ctrl.languageBadge.value }}
        </span>
        <span class="font-mono text-caption tabular-nums text-text-muted" data-testid="voice-timer">
          {{ elapsedFormatted }}
        </span>
        <span v-if="ctrl.providerSummary.value" class="text-caption text-text-subtle">
          {{ ctrl.providerSummary.value }}
        </span>
      </template>

      <template v-else-if="ctrl.phase.value === 'refining'">
        <span class="voice-spin-ring size-3.5 shrink-0 rounded-full border-2 border-session/35 border-t-session" aria-hidden="true" />
        <span class="font-medium text-text">Finishing session and refining punctuation…</span>
        <span
          class="rounded-key border border-border bg-surface-raised px-1.5 py-0.5 font-mono text-micro text-text-muted"
          data-testid="voice-language-badge"
        >
          {{ ctrl.languageBadge.value }}
        </span>
      </template>

      <template v-else-if="ctrl.phase.value === 'notice'">
        <span class="font-medium text-warn">Notice:</span>
        <span class="text-text" data-testid="voice-notice-message">{{ ctrl.statusMessage.value }}</span>
      </template>

      <template v-else-if="ctrl.phase.value === 'error'">
        <span
          class="text-text"
          :class="ctrl.errorKind.value === 'prerequisite_missing' ? 'text-text' : 'text-danger'"
          data-testid="voice-error-message"
        >
          {{ ctrl.statusMessage.value }}
        </span>
        <a
          v-if="ctrl.errorKind.value === 'prerequisite_missing'"
          href="/settings/voice"
          class="focus-ring rounded-key font-medium text-accent underline underline-offset-2 hover:text-accent-strong"
          data-testid="voice-settings-link"
          @click.prevent="openVoiceSettings"
        >
          Check Settings → Voice
        </a>
      </template>
    </div>

    <div class="flex shrink-0 items-center gap-1.5">
      <template v-if="ctrl.phase.value === 'listening'">
        <AppButton type="button" size="sm" variant="quiet" data-testid="voice-cancel" @click="ctrl.cancel()">
          Cancel
        </AppButton>
        <AppButton type="button" size="sm" variant="primary" data-testid="voice-stop" @click="ctrl.stop()">
          Stop
        </AppButton>
      </template>

      <template v-else-if="ctrl.phase.value === 'requesting_permission' || ctrl.phase.value === 'refining'">
        <AppButton type="button" size="sm" variant="quiet" data-testid="voice-cancel" @click="ctrl.cancel()">
          Cancel
        </AppButton>
      </template>

      <template v-else-if="ctrl.phase.value === 'notice' || ctrl.phase.value === 'error' || ctrl.phase.value === 'unconfigured'">
        <AppButton type="button" size="sm" variant="quiet" data-testid="voice-dismiss" @click="ctrl.dismiss()">
          {{ ctrl.phase.value === 'notice' ? 'OK' : 'Dismiss' }}
        </AppButton>
      </template>
    </div>
  </div>
</template>

<style>
.voice-live-orb {
  animation: voice-orb-breath var(--motion-loop) var(--ease-move) infinite;
}

.voice-spin-ring {
  animation: voice-spin var(--motion-spin) linear infinite;
}

@keyframes voice-orb-breath {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.45;
    transform: scale(0.85);
  }
}

@keyframes voice-spin {
  to {
    transform: rotate(360deg);
  }
}

:root[data-motion='reduced'] .voice-live-orb,
:root[data-motion='reduced'] .voice-spin-ring {
  animation: none;
}
</style>
