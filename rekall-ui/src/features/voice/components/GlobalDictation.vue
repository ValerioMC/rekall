<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import { useModalGate } from '@/composables/useModalGate'
import { useFocusedFieldName } from '@/features/voice/composables/useFocusedFieldName'
import { useDictationStore } from '@/features/voice/store/dictation.store'

/**
 * The header's one microphone. While a dialog is open it moves above the dimming, at the same
 * place, so dictation can start and stop without closing the dialog. When lifted out of the
 * header container it tracks the header's width in rem so compact folds stay in sync.
 */
const BAR_WEIGHTS: readonly number[] = [0.42, 0.8, 1, 0.62, 0.88, 0.48]

const dictation = useDictationStore()
const fieldName = useFocusedFieldName()
const { isModalOpen } = useModalGate()

const anchor = ref<HTMLElement | null>(null)
const control = ref<HTMLElement | null>(null)
const lifted = ref<{ top: string; right: string; width: number } | null>(null)
const headerWidthRem = ref<number>(Infinity)

let headerObserver: ResizeObserver | null = null

const elapsed = computed(() => {
  const seconds = dictation.elapsedSeconds % 60
  return `${Math.floor(dictation.elapsedSeconds / 60)}:${String(seconds).padStart(2, '0')}`
})

const barHeights = computed(() =>
  BAR_WEIGHTS.map((weight) => `${Math.round(Math.max(0.22, Math.min(1, dictation.audioLevel * weight)) * 100)}%`)
)

const noField = computed(() => dictation.phase === 'listening' && !fieldName.value)

const idleTone = computed(() => {
  if (dictation.phase === 'error') return 'border-danger/50 bg-danger-soft text-danger'
  if (dictation.phase === 'unconfigured') return 'border-warn/50 bg-warn-soft text-warn'
  return 'border-border bg-surface text-text-muted hover:border-border-strong hover:bg-surface-hover hover:text-text'
})

const needsVoiceSettings = computed(
  () =>
    dictation.phase === 'unconfigured' ||
    dictation.failure?.kind === 'prerequisite_missing' ||
    dictation.failure?.kind === 'permission_denied'
)

const problemTitle = computed(() => {
  if (dictation.phase === 'unconfigured') return 'Choose a voice provider'
  return dictation.failure?.kind === 'permission_denied' ? 'Microphone access is off' : 'Dictation stopped'
})

const liftedFoldClasses = computed(() => {
  if (!lifted.value) return null
  return {
    'is-lifted-70': headerWidthRem.value <= 70,
    'is-lifted-60': headerWidthRem.value <= 60,
    'is-lifted-48': headerWidthRem.value <= 48
  }
})

function measureHeaderRem(): void {
  const headerEl = anchor.value?.closest('header')
  const widthPx = headerEl ? headerEl.getBoundingClientRect().width : window.innerWidth
  const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  headerWidthRem.value = widthPx > 0 ? widthPx / rootSize : Infinity
}

function lift(): void {
  measureHeaderRem()
  const box = anchor.value?.getBoundingClientRect()
  if (!box || isModalOpen.value <= 0) {
    lifted.value = null
    return
  }
  const controlWidth = control.value?.getBoundingClientRect().width ?? 0
  lifted.value = {
    top: `${box.top}px`,
    right: `${window.innerWidth - box.right}px`,
    width: controlWidth > 0 ? controlWidth : box.width
  }
}

async function syncLift(): Promise<void> {
  await nextTick()
  lift()
}

watch(isModalOpen, lift)
watch([() => dictation.phase, fieldName], () => {
  if (isModalOpen.value > 0) void syncLift()
})

onMounted(() => {
  lift()
  window.addEventListener('resize', lift)
  const headerEl = anchor.value?.closest('header')
  if (headerEl && typeof ResizeObserver !== 'undefined') {
    headerObserver = new ResizeObserver(lift)
    headerObserver.observe(headerEl)
  }
})

onUnmounted(() => {
  window.removeEventListener('resize', lift)
  headerObserver?.disconnect()
  headerObserver = null
})
</script>

<template>
  <div ref="anchor" class="dictation-anchor relative flex h-9 shrink-0 items-center" :style="lifted && { minWidth: `${lifted.width}px` }">
    <Teleport to="body" :disabled="!lifted">
      <div
        ref="control"
        class="dictation-wrap flex items-center"
        :class="[lifted ? 'fixed z-(--z-popover)' : 'relative', liftedFoldClasses]"
        :style="lifted && { top: lifted.top, right: lifted.right }"
        data-testid="global-dictation"
        @mousedown.prevent
      >
        <div
          v-if="dictation.isOn"
          class="dictation-bar inline-flex h-9 items-center gap-2 rounded-card border bg-[color-mix(in_srgb,var(--color-session)_14%,var(--color-surface))] pr-1 pl-2.5 text-session-strong whitespace-nowrap"
          :class="noField ? 'border-warn/50' : 'border-session/42'"
          role="region"
          aria-label="Voice dictation active"
          data-testid="dictation-bar"
        >
          <span class="dictation-mic-live relative inline-flex shrink-0 items-center justify-center" aria-hidden="true">
            <svg class="size-3.75" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
              <rect x="5.5" y="1.75" width="5" height="8" rx="2.5" />
              <path d="M3.25 7.5a4.75 4.75 0 0 0 9.5 0M8 12.25v2M5.75 14.25h4.5" />
            </svg>
            <span
              class="live-indicator-dot absolute -top-px -right-0.5 size-1.5 rounded-full"
              :class="noField ? 'bg-warn' : 'bg-session-strong'"
            />
          </span>

          <span v-if="dictation.phase === 'requesting_permission'" class="text-small whitespace-nowrap text-session-strong" role="status">
            Starting…
          </span>

          <template v-else>
            <span class="dictation-eq inline-flex h-4.5 w-8 shrink-0 items-center gap-0.5" aria-hidden="true" data-testid="dictation-level">
              <span
                v-for="(height, index) in barHeights"
                :key="index"
                class="eq-bar flex-1 rounded-full bg-session-strong transition-[height] duration-(--motion-press) ease-(--ease-move)"
                :style="{ height }"
              />
            </span>
            <span class="font-mono text-small text-text tabular-nums" data-testid="dictation-timer">{{ elapsed }}</span>
            <span
              v-if="fieldName"
              class="dictation-target inline-flex max-w-36 items-center gap-1 text-small text-session-strong"
              role="status"
              :title="`Dictating into ${fieldName}`"
              data-testid="dictation-target"
            >
              <span class="dictation-target-prefix">into </span>
              <span class="truncate font-medium text-text">{{ fieldName }}</span>
            </span>
            <span
              v-else
              class="dictation-target-nofield inline-flex items-center gap-1 text-small font-medium text-warn"
              role="status"
              data-testid="dictation-target"
            >
              <svg class="size-3.25 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.4" />
                <path d="M8 5v3.5M8 11h.01" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
              Click a field
            </span>
            <span
              class="dictation-target-pip size-4.5 items-center justify-center rounded-control"
              :class="noField ? 'bg-warn-soft text-warn' : 'bg-[color-mix(in_srgb,var(--color-session)_24%,var(--color-surface))] text-text'"
              :title="fieldName ? `Dictating into ${fieldName}` : 'No text field focused'"
              aria-hidden="true"
              data-testid="dictation-target-pip"
            >
              <svg v-if="fieldName" class="size-2.75" viewBox="0 0 16 16" fill="none">
                <path d="M4 3h8M8 3v10M5 13h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
              <svg v-else class="size-2.75" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5" />
                <path d="M8 5v3.5M8 11h.01" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
              </svg>
            </span>
          </template>

          <button
            type="button"
            class="dictation-stop-btn focus-ring inline-flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-control bg-session px-2.5 text-small font-semibold text-session-ink transition-[background-color,transform] duration-(--motion-quick) ease-(--ease-move) hover:bg-session-strong active:translate-y-px"
            aria-label="Stop dictation"
            title="Stop dictation"
            data-testid="dictation-stop"
            @click="dictation.stop()"
          >
            <span class="size-2.25 shrink-0 rounded-key bg-current" aria-hidden="true" />
            <span class="dictation-stop-label">Stop</span>
          </button>

          <div
            v-if="dictation.phase === 'listening'"
            class="dictation-target-popover pointer-events-none absolute top-[calc(100%+0.375rem)] right-0 z-(--z-popover) rounded-control border px-2.5 py-1.5 text-caption whitespace-nowrap shadow-lift transition-[opacity,transform] duration-(--motion-quick) ease-(--ease-move)"
            :class="
              noField
                ? 'warn-popover border-[color-mix(in_srgb,var(--color-warn)_45%,var(--color-border-strong))] bg-surface-raised text-warn'
                : 'border-border-strong bg-surface-raised text-text-muted'
            "
            role="status"
            data-testid="dictation-target-popover"
          >
            <template v-if="fieldName">
              Dictating into <strong class="font-medium text-text">{{ fieldName }}</strong>
            </template>
            <template v-else>No text field focused — click a field to insert dictation</template>
          </div>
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
          class="absolute top-11 right-0 z-(--z-popover) w-76 rounded-card border border-border-strong bg-surface-raised px-3.5 py-3 text-left text-small text-text-muted shadow-lift"
          role="alert"
          data-testid="dictation-problem"
        >
          <p class="mb-1 font-semibold text-text">{{ problemTitle }}</p>
          <p>{{ dictation.failure?.message ?? 'Dictation needs a local or cloud voice provider before it can listen.' }}</p>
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

<style scoped>
.dictation-target-pip {
  display: none;
}

.dictation-target-popover {
  opacity: 0;
  transform: translateY(-2px);
}

@container header (max-width: 70rem) {
  .dictation-target-prefix {
    display: none;
  }
  .dictation-target {
    max-width: 6.25rem;
  }
  .dictation-eq {
    width: 1.375rem;
  }
  .eq-bar:nth-child(5),
  .eq-bar:nth-child(6) {
    display: none;
  }
}

.dictation-wrap.is-lifted-70 .dictation-target-prefix {
  display: none;
}
.dictation-wrap.is-lifted-70 .dictation-target {
  max-width: 6.25rem;
}
.dictation-wrap.is-lifted-70 .dictation-eq {
  width: 1.375rem;
}
.dictation-wrap.is-lifted-70 .eq-bar:nth-child(5),
.dictation-wrap.is-lifted-70 .eq-bar:nth-child(6) {
  display: none;
}

@container header (max-width: 60rem) {
  .dictation-eq,
  .dictation-target,
  .dictation-target-nofield {
    display: none;
  }
  .dictation-target-pip {
    display: inline-flex;
  }
  .dictation-bar:hover .dictation-target-popover,
  .dictation-bar:focus-within .dictation-target-popover,
  .dictation-target-popover.warn-popover {
    opacity: 1;
    transform: translateY(0);
  }
}

.dictation-wrap.is-lifted-60 .dictation-eq,
.dictation-wrap.is-lifted-60 .dictation-target,
.dictation-wrap.is-lifted-60 .dictation-target-nofield {
  display: none;
}
.dictation-wrap.is-lifted-60 .dictation-target-pip {
  display: inline-flex;
}
.dictation-wrap.is-lifted-60 .dictation-bar:hover .dictation-target-popover,
.dictation-wrap.is-lifted-60 .dictation-bar:focus-within .dictation-target-popover,
.dictation-wrap.is-lifted-60 .dictation-target-popover.warn-popover {
  opacity: 1;
  transform: translateY(0);
}

@container header (max-width: 48rem) {
  .dictation-stop-label {
    display: none;
  }
  .dictation-stop-btn {
    width: 1.75rem;
    padding: 0;
  }
  .dictation-bar {
    gap: 0.375rem;
    padding-left: 0.5rem;
  }
}

.dictation-wrap.is-lifted-48 .dictation-stop-label {
  display: none;
}
.dictation-wrap.is-lifted-48 .dictation-stop-btn {
  width: 1.75rem;
  padding: 0;
}
.dictation-wrap.is-lifted-48 .dictation-bar {
  gap: 0.375rem;
  padding-left: 0.5rem;
}
</style>
