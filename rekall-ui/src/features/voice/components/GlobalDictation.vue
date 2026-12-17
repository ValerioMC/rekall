<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import { useModalGate } from '@/composables/useModalGate'
import { useFocusedFieldName } from '@/features/voice/composables/useFocusedFieldName'
import { useDictationStore } from '@/features/voice/store/dictation.store'

/**
 * The header's one microphone. While a dialog is open it moves above the dimming, at the same
 * place, so dictation can start and stop without closing the dialog.
 */
const BAR_WEIGHTS: readonly number[] = [0.4, 0.55, 0.8, 0.45, 0.6, 0.95, 0.7, 0.5, 1, 0.75, 0.55, 0.65, 0.85, 0.45]

const dictation = useDictationStore()
const fieldName = useFocusedFieldName()
const { isModalOpen } = useModalGate()

const anchor = ref<HTMLElement | null>(null)
const lifted = ref<{ top: string; right: string; width: number } | null>(null)

const elapsed = computed(() => {
  const seconds = dictation.elapsedSeconds % 60
  return `${Math.floor(dictation.elapsedSeconds / 60)}:${String(seconds).padStart(2, '0')}`
})

const barHeights = computed(() =>
  BAR_WEIGHTS.map((weight) => `${Math.round(Math.max(0.18, Math.min(1, dictation.audioLevel * weight)) * 100)}%`)
)

const idleTone = computed(() => {
  if (dictation.phase === 'error') return 'border-danger/45 bg-danger-soft text-danger'
  if (dictation.phase === 'unconfigured') return 'border-warn/45 bg-warn-soft text-warn'
  return 'border-border bg-surface text-text-muted hover:border-border-strong hover:bg-surface-hover hover:text-text'
})

const needsVoiceSettings = computed(
  () => dictation.phase === 'unconfigured' || dictation.failure?.kind === 'prerequisite_missing'
)

const problemTitle = computed(() => {
  if (dictation.phase === 'unconfigured') return 'Choose a voice provider'
  return dictation.failure?.kind === 'permission_denied' ? 'Microphone access is off' : 'Dictation stopped'
})

function lift(): void {
  const box = anchor.value?.getBoundingClientRect()
  lifted.value =
    box && isModalOpen.value > 0
      ? { top: `${box.top}px`, right: `${window.innerWidth - box.right}px`, width: box.width }
      : null
}

watch(isModalOpen, lift)

onMounted(() => {
  lift()
  window.addEventListener('resize', lift)
})

onUnmounted(() => window.removeEventListener('resize', lift))
</script>

<template>
  <div ref="anchor" class="h-9 shrink-0" :style="lifted && { minWidth: `${lifted.width}px` }">
    <Teleport to="body" :disabled="!lifted">
      <div
        class="flex items-center"
        :class="lifted ? 'fixed z-(--z-popover)' : 'relative'"
        :style="lifted && { top: lifted.top, right: lifted.right }"
        data-testid="global-dictation"
        @mousedown.prevent
      >
        <div
          v-if="dictation.isOn"
          class="flex h-9 items-center gap-2.5 rounded-card border border-session/35 bg-[color-mix(in_srgb,var(--color-session)_14%,var(--color-surface))] pr-1 pl-2.75 text-session-strong"
          data-testid="dictation-bar"
        >
          <svg class="size-4 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true">
            <rect x="5.5" y="1.75" width="5" height="8" rx="2.5" />
            <path d="M3.25 7.5a4.75 4.75 0 0 0 9.5 0M8 12.25v2M5.75 14.25h4.5" />
          </svg>
          <span v-if="dictation.phase === 'requesting_permission'" class="text-small whitespace-nowrap" role="status">
            Starting…
          </span>
          <template v-else>
            <span class="flex h-5.5 w-16 items-center gap-0.5 @max-[30rem]:hidden" aria-hidden="true" data-testid="dictation-level">
              <span
                v-for="(height, index) in barHeights"
                :key="index"
                class="flex-1 rounded-full bg-session-strong transition-[height] duration-(--motion-press) ease-(--ease-move)"
                :style="{ height }"
              />
            </span>
            <span class="font-mono text-small text-text tabular-nums" data-testid="dictation-timer">{{ elapsed }}</span>
            <span class="max-w-44 truncate text-small @max-[44rem]:hidden" role="status" data-testid="dictation-target">
              <template v-if="fieldName">into <b class="font-medium text-text">{{ fieldName }}</b></template>
              <span v-else class="text-warn">Click a text field</span>
            </span>
          </template>
          <button
            type="button"
            class="focus-ring inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-control bg-session px-2.5 text-small font-semibold text-session-ink hover:bg-session-strong"
            data-testid="dictation-stop"
            @click="dictation.stop()"
          >
            <span class="size-2.25 rounded-key bg-current" aria-hidden="true" />
            Stop
          </button>
        </div>

        <button
          v-else
          type="button"
          class="focus-ring inline-flex size-9 cursor-pointer items-center justify-center rounded-card border transition-[background-color,border-color,color] duration-(--motion-quick) ease-(--ease-move)"
          :class="idleTone"
          aria-label="Start dictation"
          title="Start dictation"
          data-testid="dictation-start"
          @click="dictation.start()"
        >
          <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true">
            <rect x="5.5" y="1.75" width="5" height="8" rx="2.5" />
            <path d="M3.25 7.5a4.75 4.75 0 0 0 9.5 0M8 12.25v2M5.75 14.25h4.5" />
          </svg>
        </button>

        <div
          v-if="dictation.phase === 'error' || dictation.phase === 'unconfigured'"
          class="absolute top-11 right-0 w-76 rounded-card border border-border-strong bg-surface-raised px-3.5 py-3 text-left text-small text-text-muted shadow-lift"
          role="alert"
          data-testid="dictation-problem"
        >
          <p class="mb-1 font-semibold text-text">{{ problemTitle }}</p>
          <p>{{ dictation.failure?.message ?? 'Dictation needs one before it can listen.' }}</p>
          <div class="mt-2 flex items-center justify-between gap-3">
            <RouterLink
              v-if="needsVoiceSettings"
              to="/settings/voice"
              class="focus-ring rounded-key font-medium text-accent hover:text-accent-strong"
              data-testid="dictation-settings-link"
              @click="dictation.dismiss()"
            >
              Open Settings → Voice
            </RouterLink>
            <AppButton type="button" size="sm" variant="quiet" class="ml-auto" data-testid="dictation-dismiss" @click="dictation.dismiss()">
              Dismiss
            </AppButton>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
