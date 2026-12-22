<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import { useModalGate } from '@/composables/useModalGate'
import { useFocusedFieldName } from '@/features/voice/composables/useFocusedFieldName'
import { VOICE_LANGUAGES } from '@/features/voice/model/voice'
import { useDictationStore } from '@/features/voice/store/dictation.store'

/**
 * The header's one microphone. One persistent capsule morphs smoothly between the idle 36px key
 * and the active dictation bar, animating width and state transitions in both directions. While a
 * dialog is open it lifts above the dimming at the same place, tracking the header's width in rem
 * so compact folds stay in sync.
 */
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

const languageLabel = computed(() => VOICE_LANGUAGES.find(({ value }) => value === dictation.language)?.label)
const targetName = computed(() => dictation.destinationName ?? fieldName.value)
const headerProvisional = computed(() => (dictation.destinationName ? '' : dictation.provisional))
const noField = computed(() => dictation.phase === 'listening' && !targetName.value)
const isListening = computed(() => dictation.phase === 'listening')
const isStarting = computed(() => dictation.phase === 'starting' || dictation.phase === 'downloading')
const isFinishing = computed(() => dictation.phase === 'finishing')

const pendingLabel = computed(() => {
  switch (dictation.phase) {
    case 'starting': return 'Starting…'
    case 'downloading': return 'Downloading Apple speech model…'
    case 'finishing': return 'Finishing…'
    default: return ''
  }
})

const eqStateClass = computed(() => {
  if (noField.value) return 'dictation-eq--warn'
  if (isListening.value) return 'dictation-eq--live'
  if (isStarting.value) return 'dictation-eq--starting'
  if (isFinishing.value) return 'dictation-eq--settling'
  return ''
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
watch([() => dictation.phase, targetName], () => {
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
          class="dictation-morph inline-flex h-9 items-center rounded-card border whitespace-nowrap"
          :class="{
            'is-active': dictation.isOn,
            'is-warn': noField,
            'is-starting': isStarting,
            'is-listening': isListening
          }"
          :role="dictation.isOn ? 'region' : undefined"
          :aria-label="dictation.isOn ? 'Voice dictation active' : undefined"
          :data-testid="dictation.isOn ? 'dictation-bar' : undefined"
        >
          <button
            type="button"
            class="dictation-mic-trigger focus-ring relative inline-flex shrink-0 items-center justify-center"
            :aria-label="dictation.isOn ? 'Microphone active' : 'Start dictation'"
            :title="dictation.isOn ? undefined : `Start dictation · ${languageLabel}`"
            :tabindex="dictation.isOn ? -1 : 0"
            :aria-hidden="dictation.isOn ? 'true' : undefined"
            :data-testid="!dictation.isOn ? 'dictation-start' : undefined"
            @click="!dictation.isOn && dictation.start()"
          >
            <span
              class="dictation-pulse-ring pointer-events-none absolute inset-0 rounded-full"
              :class="{
                'is-pulsing': isListening && !noField,
                'is-pulsing-starting': isStarting
              }"
              aria-hidden="true"
            />
            <svg class="dictation-mic-svg size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" aria-hidden="true">
              <rect x="5.5" y="1.75" width="5" height="8" rx="2.5" />
              <path d="M3.25 7.5a4.75 4.75 0 0 0 9.5 0M8 12.25v2M5.75 14.25h4.5" />
            </svg>
          </button>

          <div class="dictation-expand" :aria-hidden="!dictation.isOn">
            <div class="dictation-expand-inner">
              <div class="dictation-expand-content">
                <span class="dictation-eq" :class="eqStateClass" aria-hidden="true">
                  <span class="dictation-eq-bar" />
                  <span class="dictation-eq-bar" />
                  <span class="dictation-eq-bar" />
                </span>

                <div class="dictation-phases">
                  <div class="dictation-phase" :class="{ 'is-shown': Boolean(pendingLabel) }">
                    <div class="dictation-phase-inner">
                      <span v-if="pendingLabel" class="text-small whitespace-nowrap text-session-strong" role="status">
                        {{ pendingLabel }}
                      </span>
                    </div>
                  </div>

                  <div class="dictation-phase" :class="{ 'is-shown': isListening }">
                    <div class="dictation-phase-inner">
                      <template v-if="isListening">
                        <span class="font-mono text-small text-text tabular-nums" data-testid="dictation-timer">{{ elapsed }}</span>
                        <span
                          v-if="targetName"
                          class="dictation-target inline-flex max-w-36 items-center gap-1 text-small text-session-strong"
                          role="status"
                          :title="`Dictating into ${targetName}`"
                          data-testid="dictation-target"
                        >
                          <span class="dictation-target-prefix">into </span>
                          <span class="truncate font-medium text-text">{{ targetName }}</span>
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
                          :title="targetName ? `Dictating into ${targetName}` : 'No text field focused'"
                          aria-hidden="true"
                          data-testid="dictation-target-pip"
                        >
                          <svg v-if="targetName" class="size-2.75" viewBox="0 0 16 16" fill="none">
                            <path d="M4 3h8M8 3v10M5 13h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                          </svg>
                          <svg v-else class="size-2.75" viewBox="0 0 16 16" fill="none">
                            <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5" />
                            <path d="M8 5v3.5M8 11h.01" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                          </svg>
                        </span>
                      </template>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  class="dictation-stop-btn focus-ring inline-flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-control bg-session px-2.5 text-small font-semibold text-session-ink transition-[background-color,opacity,transform] duration-(--motion-quick) ease-(--ease-move) hover:bg-session-strong active:scale-95 disabled:cursor-default disabled:opacity-50"
                  aria-label="Stop dictation"
                  title="Stop dictation"
                  :tabindex="dictation.isOn ? 0 : -1"
                  :disabled="!dictation.isOn || isFinishing"
                  data-testid="dictation-stop"
                  @click="dictation.stop()"
                >
                  <span class="size-2.25 shrink-0 rounded-key bg-current" aria-hidden="true" />
                  <span class="dictation-stop-label">Stop</span>
                </button>
              </div>
            </div>
          </div>

          <div
            v-if="isListening && !headerProvisional"
            class="dictation-target-popover pointer-events-none absolute top-[calc(100%+0.375rem)] right-0 z-(--z-popover) rounded-control border px-2.5 py-1.5 text-caption whitespace-nowrap shadow-lift transition-[opacity,transform] duration-(--motion-quick) ease-(--ease-move)"
            :class="
              noField
                ? 'warn-popover border-[color-mix(in_srgb,var(--color-warn)_45%,var(--color-border-strong))] bg-surface-raised text-warn'
                : 'border-border-strong bg-surface-raised text-text-muted'
            "
            role="status"
            data-testid="dictation-target-popover"
          >
            <template v-if="targetName">
              Dictating into <strong class="font-medium text-text">{{ targetName }}</strong>
            </template>
            <template v-else>No text field focused — click a field to insert dictation</template>
          </div>

          <Transition name="dictation-popover">
            <p
              v-if="headerProvisional"
              class="pointer-events-none absolute top-11 right-0 z-(--z-popover) w-76 origin-top-right rounded-card border border-border-strong bg-surface-raised px-3.5 py-2 text-small whitespace-normal text-text-muted shadow-lift wrap-anywhere"
              aria-label="Provisional dictation"
              data-testid="dictation-provisional"
            >{{ headerProvisional }}</p>
          </Transition>
        </div>

        <Transition name="dictation-popover">
          <div
            v-if="dictation.phase === 'error'"
            class="absolute top-11 right-0 z-(--z-popover) w-76 origin-top-right rounded-card border border-border-strong bg-surface-raised px-3.5 py-3 text-left text-small text-text-muted shadow-lift"
            role="alert"
            data-testid="dictation-problem"
          >
            <p class="mb-1 font-semibold text-text">Dictation stopped</p>
            <p>{{ dictation.failure }}</p>
            <div class="mt-2 flex items-center justify-between gap-3">
              <AppButton type="button" size="sm" variant="quiet" class="ml-auto" data-testid="dictation-dismiss" @click="dictation.dismiss()">
                Dismiss
              </AppButton>
            </div>
          </div>
        </Transition>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.dictation-morph {
  position: relative;
  padding: 0;
  border-color: var(--color-border);
  background: var(--color-surface);
  color: var(--color-text-muted);
  transition:
    background-color var(--motion-move) var(--ease-enter),
    border-color var(--motion-move) var(--ease-enter),
    color var(--motion-move) var(--ease-enter),
    padding var(--motion-move) var(--ease-enter);
}

@media (hover: hover) and (pointer: fine) {
  .dictation-morph:not(.is-active):hover {
    border-color: var(--color-border-strong);
    background: var(--color-surface-hover);
    color: var(--color-text);
  }
}

.dictation-morph.is-active {
  padding: 0 0.25rem 0 0.375rem;
  border-color: color-mix(in srgb, var(--color-session) 45%, transparent);
  background: color-mix(in srgb, var(--color-session) 14%, var(--color-surface));
  color: var(--color-session-strong);
}

.dictation-morph.is-active.is-warn {
  border-color: color-mix(in srgb, var(--color-warn) 52%, transparent);
  background: color-mix(in srgb, var(--color-warn) 11%, var(--color-surface));
  color: var(--color-warn);
}

.dictation-mic-trigger {
  width: 2.125rem;
  height: 2.125rem;
  border-radius: var(--radius-card);
  background: transparent;
  color: inherit;
  cursor: pointer;
  transition:
    width var(--motion-move) var(--ease-enter),
    height var(--motion-move) var(--ease-enter),
    border-radius var(--motion-move) var(--ease-enter),
    background-color var(--motion-move) var(--ease-enter),
    color var(--motion-move) var(--ease-enter),
    transform var(--motion-press) var(--ease-enter);
}

@media (hover: hover) and (pointer: fine) {
  .dictation-morph:not(.is-active) .dictation-mic-trigger:hover .dictation-mic-svg {
    transform: scale(1.06);
  }
}

.dictation-morph:not(.is-active) .dictation-mic-trigger:active {
  transform: scale(0.92);
}

.dictation-morph.is-active .dictation-mic-trigger {
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--color-session) 24%, var(--color-surface));
  color: var(--color-session-strong);
  cursor: default;
  pointer-events: none;
}

.dictation-morph.is-active.is-warn .dictation-mic-trigger {
  background: var(--color-warn-soft);
  color: var(--color-warn);
}

.dictation-mic-svg {
  transition: transform var(--motion-move) var(--ease-enter);
}

.dictation-morph.is-active .dictation-mic-svg {
  transform: scale(0.86);
}

.dictation-pulse-ring {
  border: 1.5px solid var(--color-session-strong);
  opacity: 0;
  transition: opacity var(--motion-quick) var(--ease-enter);
}

.dictation-pulse-ring.is-pulsing {
  animation: dictation-ring-pulse var(--motion-loop) var(--ease-enter) infinite;
}

.dictation-pulse-ring.is-pulsing-starting {
  animation: dictation-ring-pulse var(--motion-loop) var(--ease-enter) infinite;
}

/* Smooth horizontal expand/collapse track (0fr <-> 1fr) */
.dictation-expand {
  display: grid;
  grid-template-columns: 0fr;
  opacity: 0;
  transform: translateX(6px) scale(0.97);
  pointer-events: none;
  transition:
    grid-template-columns var(--motion-move) var(--ease-enter),
    opacity var(--motion-quick) var(--ease-enter),
    transform var(--motion-move) var(--ease-enter);
}

.dictation-morph.is-active .dictation-expand {
  grid-template-columns: 1fr;
  opacity: 1;
  transform: translateX(0) scale(1);
  pointer-events: auto;
}

.dictation-expand-inner {
  overflow: hidden;
  min-width: 0;
  display: flex;
  align-items: center;
}

.dictation-expand-content {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding-left: 0.4375rem;
}

/* Smooth phase width transitions (pending <-> listening) */
.dictation-phases {
  display: inline-flex;
  align-items: center;
}

.dictation-phase {
  display: grid;
  grid-template-columns: 0fr;
  opacity: 0;
  transform: translateX(4px);
  transition:
    grid-template-columns var(--motion-move) var(--ease-enter),
    opacity var(--motion-quick) var(--ease-enter),
    transform var(--motion-move) var(--ease-enter);
}

.dictation-phase.is-shown {
  grid-template-columns: 1fr;
  opacity: 1;
  transform: translateX(0);
}

.dictation-phase-inner {
  overflow: hidden;
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

/* 3-bar acoustic level indicator: compositor scaleY only */
.dictation-eq {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 0.75rem;
  flex-shrink: 0;
}

.dictation-eq-bar {
  width: 2px;
  height: 0.75rem;
  border-radius: 9999px;
  background: var(--color-session-strong);
  transform-origin: center;
  transform: scaleY(0.28);
  transition:
    background-color var(--motion-quick) var(--ease-move),
    opacity var(--motion-quick) var(--ease-move),
    transform var(--motion-quick) var(--ease-enter);
}

.dictation-eq--live .dictation-eq-bar:nth-child(1) {
  animation: dictation-eq-wave var(--motion-spin) var(--ease-move) infinite alternate;
}

.dictation-eq--live .dictation-eq-bar:nth-child(2) {
  animation: dictation-eq-wave-tall var(--motion-spin) var(--ease-move) 160ms infinite alternate;
}

.dictation-eq--live .dictation-eq-bar:nth-child(3) {
  animation: dictation-eq-wave var(--motion-spin) var(--ease-move) 320ms infinite alternate;
}

.dictation-eq--starting .dictation-eq-bar {
  animation: dictation-eq-wait var(--motion-loop) var(--ease-move) infinite alternate;
}

.dictation-eq--starting .dictation-eq-bar:nth-child(2) {
  animation-delay: 180ms;
}

.dictation-eq--starting .dictation-eq-bar:nth-child(3) {
  animation-delay: 360ms;
}

.dictation-eq--warn .dictation-eq-bar {
  animation: none;
  background: var(--color-warn);
  transform: scaleY(0.24);
}

.dictation-eq--settling .dictation-eq-bar {
  animation: none;
  opacity: 0.65;
  transform: scaleY(0.22);
}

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
}

.dictation-wrap.is-lifted-70 .dictation-target-prefix {
  display: none;
}
.dictation-wrap.is-lifted-70 .dictation-target {
  max-width: 6.25rem;
}

@container header (max-width: 60rem) {
  .dictation-target,
  .dictation-target-nofield {
    display: none;
  }
  .dictation-target-pip {
    display: inline-flex;
  }
  .dictation-morph.is-active:hover .dictation-target-popover,
  .dictation-morph.is-active:focus-within .dictation-target-popover,
  .dictation-target-popover.warn-popover {
    opacity: 1;
    transform: translateY(0);
  }
}

.dictation-wrap.is-lifted-60 .dictation-target,
.dictation-wrap.is-lifted-60 .dictation-target-nofield {
  display: none;
}
.dictation-wrap.is-lifted-60 .dictation-target-pip {
  display: inline-flex;
}
.dictation-wrap.is-lifted-60 .dictation-morph.is-active:hover .dictation-target-popover,
.dictation-wrap.is-lifted-60 .dictation-morph.is-active:focus-within .dictation-target-popover,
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
  .dictation-expand-content {
    gap: 0.375rem;
    padding-left: 0.375rem;
  }
}

.dictation-wrap.is-lifted-48 .dictation-stop-label {
  display: none;
}
.dictation-wrap.is-lifted-48 .dictation-stop-btn {
  width: 1.75rem;
  padding: 0;
}
.dictation-wrap.is-lifted-48 .dictation-expand-content {
  gap: 0.375rem;
  padding-left: 0.375rem;
}
</style>
