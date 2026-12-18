<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useToastStore } from '@/stores/toast.store'

const store = useToastStore()
const { toasts } = storeToRefs(store)
</script>

<template>
  <div
    class="pointer-events-none fixed right-5 bottom-16 z-(--z-toast) flex w-[calc(100%-2.5rem)] max-w-sm flex-col gap-2"
  >
    <TransitionGroup
      name="toast"
      @before-leave="(element) => element.setAttribute('inert', '')"
    >
      <div
        v-for="toast in toasts"
        :key="toast.id"
        data-testid="toast"
        class="toast-card pointer-events-auto relative flex items-start gap-2.5 overflow-hidden rounded-card border bg-surface-raised px-3 pt-2.5 pb-3 text-body text-text shadow-lift transition-[border-color,background-color] duration-(--motion-quick) ease-(--ease-move)"
        :class="
          toast.kind === 'error'
            ? 'border-danger/45 hover:border-danger/65'
            : 'border-border-strong hover:border-border-field'
        "
        :role="toast.kind === 'error' ? 'alert' : 'status'"
        @mouseenter="store.pause(toast.id)"
        @mouseleave="store.resume(toast.id)"
        @focusin="store.pause(toast.id)"
        @focusout="store.resume(toast.id)"
      >
        <span
          class="mt-0.5 grid size-5.5 shrink-0 place-items-center rounded-full border"
          :class="
            toast.kind === 'error'
              ? 'border-danger/40 bg-danger-soft text-danger'
              : 'border-safe/35 bg-safe-soft text-safe'
          "
          aria-hidden="true"
        >
          <svg v-if="toast.kind === 'error'" viewBox="0 0 14 14" fill="none" class="size-3.25">
            <path d="M7 4v3.5M7 10h.01" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          </svg>
          <svg v-else viewBox="0 0 14 14" fill="none" class="size-3.25">
            <path d="M3.2 7.4l2.5 2.5 5.1-5.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>

        <p class="min-w-0 flex-1 pt-px leading-snug wrap-anywhere">{{ toast.message }}</p>

        <div class="ml-0.5 flex shrink-0 items-center gap-1">
          <button
            v-if="toast.action"
            type="button"
            class="focus-ring inline-flex h-6.5 shrink-0 cursor-pointer items-center rounded-control border border-accent/40 bg-accent-soft px-2.5 text-small font-medium text-accent-strong transition-[background-color,border-color,color] duration-(--motion-quick) ease-(--ease-move) hover:border-accent/65 hover:text-text"
            data-testid="toast-action"
            @click="store.act(toast.id)"
          >
            {{ toast.action.label }}
          </button>
          <button
            type="button"
            class="focus-ring grid size-6.5 shrink-0 cursor-pointer place-items-center rounded-control text-text-subtle transition-[background-color,color] duration-(--motion-quick) ease-(--ease-move) hover:bg-surface-hover hover:text-text"
            aria-label="Dismiss"
            @click="store.dismiss(toast.id)"
          >
            <svg viewBox="0 0 14 14" fill="none" class="size-3">
              <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </button>
        </div>

        <div class="pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 bg-border/60" aria-hidden="true">
          <div
            class="toast-progress-bar h-full w-full origin-left"
            :class="toast.kind === 'error' ? 'bg-danger/75' : 'bg-safe/75'"
            :style="{ '--toast-duration': `${toast.durationMs}ms` }"
          />
        </div>
      </div>
    </TransitionGroup>
  </div>
</template>
