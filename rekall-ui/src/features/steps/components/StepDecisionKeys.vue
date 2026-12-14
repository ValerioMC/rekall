<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import CloseGlyph from '@/components/ui/CloseGlyph.vue'
import type { TaskStep } from '@/features/steps/model/task-step'

const props = defineProps<{
  step: TaskStep | null
  acceptance: { readonly number: number; readonly title: string } | null
  reopening: boolean
  maxWidth?: string
}>()

defineEmits<{ accept: []; 'send-back': []; 'mark-done': []; reopen: []; dismiss: [] }>()

const canMarkDone = computed(() => props.step?.state === 'OPEN' || props.step?.state === 'RUNNING')
const hasDecision = computed(() => props.step?.state === 'CLAIMED' || canMarkDone.value)
const visible = computed(() => props.acceptance !== null || hasDecision.value)
</script>

<template>
  <footer :class="visible && 'border-t border-border bg-surface'" :data-testid="visible ? 'decision-actions' : undefined">
    <div class="mx-auto flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2" :class="visible && 'px-7 py-3'" :style="{ maxWidth }">
      <div :class="acceptance ? 'flex min-w-0 grow basis-56 items-center gap-1' : 'sr-only'">
        <p role="status" class="flex min-w-0 max-w-88 items-center gap-2 text-small leading-tight">
          <template v-if="acceptance">
            <svg class="size-4 shrink-0 text-safe" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="m3.5 8 3 3 6-6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <span class="min-w-0">
              <span class="block font-medium text-text">Step {{ acceptance.number }} accepted</span>
              {{ ' ' }}
              <span class="block truncate text-caption text-text-muted" :title="acceptance.title">{{ acceptance.title }}</span>
            </span>
          </template>
        </p>
        <template v-if="acceptance">
          <AppButton
            variant="quiet"
            size="sm"
            class="ml-1 shrink-0"
            :aria-label="`Reopen step ${acceptance.number}`"
            :loading="reopening"
            data-testid="reopen-accepted-step"
            @click="$emit('reopen')"
          >
            Reopen
          </AppButton>
          <AppButton
            variant="quiet"
            size="icon"
            aria-label="Dismiss acceptance"
            data-testid="dismiss-step-acceptance"
            @click="$emit('dismiss')"
          >
            <CloseGlyph />
          </AppButton>
        </template>
      </div>

      <div v-if="hasDecision" class="ml-auto flex flex-wrap items-center justify-end gap-2" data-testid="decision-keys">
        <template v-if="step?.state === 'CLAIMED'">
          <AppButton variant="secondary" data-testid="step-send-back" @click="$emit('send-back')">Send back</AppButton>
          <AppButton variant="primary" data-testid="step-accept" @click="$emit('accept')">Accept</AppButton>
        </template>
        <AppButton v-else data-testid="decision-mark-done" @click="$emit('mark-done')">
          Mark done myself
        </AppButton>
      </div>
    </div>
  </footer>
</template>
