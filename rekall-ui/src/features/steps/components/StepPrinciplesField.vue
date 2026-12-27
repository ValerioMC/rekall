<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import CloseGlyph from '@/components/ui/CloseGlyph.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { splitName, toggledNames, type NameOption } from '@/features/steps/lib/step-principles'
import type { TaskStep } from '@/features/steps/model/task-step'
import { useConsoleStore } from '@/stores/console.store'

const props = defineProps<{ step: TaskStep; offered: readonly NameOption[] }>()

const store = useConsoleStore()
const { isRunning, run } = useAsyncAction()
const open = ref(false)
const addButton = useTemplateRef<HTMLButtonElement>('addButton')

const editable = computed(() => props.step.state === 'DRAFT' || props.step.state === 'OPEN')
const chips = computed(() => props.step.principles.map((value) => ({ value, ...splitName(value) })))
const addLabel = computed(() => (chips.value.length ? 'Add' : 'Add a language or framework'))
const note = computed(() => {
  if (editable.value) return chips.value.length ? null : 'None named. The session reads the step and chooses.'
  return props.step.state === 'RUNNING' ? 'Fixed while the step runs.' : null
})

function toggle(value: string): void {
  const principles = toggledNames(props.step.principles, value, props.offered)
  void run(() => store.saveStep(props.step.id, { principles }))
}

function close(): void {
  open.value = false
  addButton.value?.focus()
}
</script>

<template>
  <div class="mb-3" data-testid="step-principles">
    <span class="eyebrow mb-1.5 block">Languages and frameworks</span>
    <p v-if="!editable && !chips.length" class="text-caption text-text-subtle">None were named.</p>
    <div v-else class="flex min-w-0 flex-wrap items-center gap-1.5">
      <span
        v-for="chip in chips"
        :key="chip.value"
        class="inline-flex h-6 items-center gap-1 rounded-key border border-border-strong bg-surface-raised pl-2 text-caption whitespace-nowrap text-text"
        :class="editable ? 'pr-0.5' : 'pr-2'"
        data-testid="principle-chip"
      >
        <span v-if="chip.language" class="text-text-subtle">{{ chip.language }} /</span>
        {{ chip.name }}
        <button
          v-if="editable"
          type="button"
          class="focus-ring grid size-5 place-items-center rounded-key text-text-subtle transition-colors hover:bg-surface-hover hover:text-text"
          :aria-label="`Remove ${chip.value}`"
          :disabled="isRunning"
          data-testid="principle-chip-remove"
          @click="toggle(chip.value)"
        >
          <CloseGlyph small />
        </button>
      </span>
      <template v-if="editable && offered.length">
        <button
          ref="addButton"
          type="button"
          class="focus-ring inline-flex h-6 items-center gap-1 rounded-key border border-dashed border-border-strong px-2 text-caption text-text-muted transition-colors hover:border-border-field hover:text-text"
          :aria-expanded="open"
          aria-haspopup="dialog"
          data-testid="principle-add"
          @click="open = !open"
          @keydown.escape.stop="close"
        >
          <svg class="size-2.5" viewBox="0 0 10 10" fill="none" aria-hidden="true">
            <path d="M5 1.5v7M1.5 5h7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          </svg>
          {{ addLabel }}
        </button>
        <div
          v-if="open"
          class="mt-0.5 w-60 max-w-full basis-full rounded-control border border-border-strong bg-surface shadow-lift"
          role="dialog"
          aria-label="Languages and frameworks for this step"
          data-testid="principle-picker"
          @keydown.escape.stop="close"
        >
          <div class="max-h-58 overflow-y-auto p-1">
            <label
              v-for="option in offered"
              :key="option.value"
              class="flex h-7 cursor-pointer items-center gap-2 rounded-key pr-2 text-small hover:bg-surface-hover"
              :class="option.nested ? 'pl-7 text-text-muted' : 'pl-2 text-text'"
              data-testid="principle-option"
            >
              <input
                type="checkbox"
                class="accent-accent"
                :checked="step.principles.includes(option.value)"
                :disabled="isRunning"
                @change="toggle(option.value)"
              />
              {{ option.nested ? option.name : option.value.replace('/', ' / ') }}
            </label>
          </div>
          <p class="border-t border-border px-2.5 py-2 text-caption text-text-subtle">
            General and this project’s own principles always load.
          </p>
        </div>
      </template>
    </div>
    <p v-if="note" class="mt-2 text-caption text-text-subtle">{{ note }}</p>
  </div>
</template>
