<script setup lang="ts">
import { computed } from 'vue'
import type { LaunchEffortScale } from '@/features/claude/composables/useLaunchModelChoices'

/** The effort levels as one notched scale, lowest first, or the reason the model takes none. */
const props = defineProps<{
  scale: LaunchEffortScale
  selected: string
}>()

const emit = defineEmits<{ choose: [value: string] }>()

const levels = computed(() => (props.scale.kind === 'levels' ? props.scale.levels : []))
const rungs = computed(() => levels.value.length - 1)

function stepLabel(value: string, label: string): string {
  if (value === 'default') return 'Default'
  return value === 'xhigh' ? 'X-high' : label
}

function rungHeight(rung: number): string {
  return `${4 + rung * 1.5}px`
}
</script>

<template>
  <div role="group" aria-label="Effort" data-testid="launch-effort">
    <p class="px-2 pt-2 pb-1.5 text-caption text-text-muted">Effort</p>
    <div
      v-if="scale.kind === 'levels'"
      class="mx-0.5 mb-0.5 grid auto-cols-fr grid-flow-col gap-0.5 rounded-control bg-canvas p-0.75 shadow-well"
    >
      <button
        v-for="(level, index) in levels"
        :key="level.value"
        type="button"
        role="menuitemradio"
        tabindex="-1"
        class="focus-ring-inset grid h-10 min-w-0 cursor-pointer content-center justify-items-center gap-0.75 rounded-key px-0.5 text-caption font-medium whitespace-nowrap transition-colors duration-(--motion-quick)"
        :class="
          level.value === selected
            ? 'bg-surface-raised text-text shadow-key outline outline-1 -outline-offset-1 outline-border-field'
            : 'text-text-muted hover:bg-surface hover:text-text'
        "
        :aria-checked="level.value === selected"
        :aria-label="level.value === 'default' ? 'Default effort' : level.label"
        :data-effort-option="level.value"
        @click="emit('choose', level.value)"
      >
        <span class="inline-flex h-2.25 items-end gap-0.5" aria-hidden="true">
          <i
            v-for="rung in rungs"
            :key="rung"
            class="w-0.5 rounded-full bg-current"
            :class="rung <= index ? 'opacity-100' : 'opacity-30'"
            :style="{ height: rungHeight(rung - 1) }"
          />
        </span>
        <span class="max-w-full truncate">{{ stepLabel(level.value, level.label) }}</span>
      </button>
    </div>
    <p
      v-else
      class="mx-0.5 mb-0.5 rounded-control border border-dashed border-border-strong px-2.5 py-2 text-caption leading-snug text-text-subtle"
      data-testid="launch-effort-none"
    >
      {{ scale.reason }}
    </p>
  </div>
</template>
