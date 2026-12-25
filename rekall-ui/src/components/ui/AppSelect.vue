<script setup lang="ts">
import { computed, useSlots } from 'vue'

export type SelectOption = Readonly<{ value: string; label: string; disabled?: boolean; group?: string }>

interface OptionRun {
  readonly group: string | undefined
  readonly options: readonly SelectOption[]
}

const props = withDefaults(
  defineProps<{
    modelValue: string | null
    options: readonly SelectOption[]
    id?: string
    describedBy?: string
    /** Names the select when no visible label sits beside it. */
    ariaLabel?: string
    placeholder?: string
    disabled?: boolean
  }>(),
  { id: undefined, describedBy: undefined, ariaLabel: undefined, placeholder: undefined, disabled: false }
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const runs = computed(() =>
  props.options.reduce<OptionRun[]>((found, option) => {
    const last = found.at(-1)
    if (last && last.group === option.group) return [...found.slice(0, -1), { ...last, options: [...last.options, option] }]
    return [...found, { group: option.group, options: [option] }]
  }, [])
)

// A `trailing` slot sits inside the field, right-aligned before the chevron, and describes the chosen option.
const slots = useSlots()
</script>

<template>
  <div class="relative">
    <select
      :id="id"
      :value="modelValue ?? ''"
      :disabled="disabled"
      :aria-describedby="describedBy"
      :aria-label="ariaLabel"
      class="field text-text h-(--spacing-control) w-full cursor-pointer appearance-none rounded-control pl-3 text-body"
      :class="slots.trailing ? 'pr-28' : 'pr-9'"
      @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
    >
      <option v-if="placeholder" value="">{{ placeholder }}</option>
      <template v-for="run in runs" :key="run.group ?? run.options[0]?.value">
        <optgroup v-if="run.group" :label="run.group">
          <option v-for="option in run.options" :key="option.value" :value="option.value" :disabled="option.disabled">
            {{ option.label }}
          </option>
        </optgroup>
        <template v-else>
          <option v-for="option in run.options" :key="option.value" :value="option.value" :disabled="option.disabled">
            {{ option.label }}
          </option>
        </template>
      </template>
    </select>
    <span
      v-if="slots.trailing"
      class="pointer-events-none absolute right-9 top-1/2 flex -translate-y-1/2 items-center"
    >
      <slot name="trailing" />
    </span>
    <svg
      class="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-text-subtle"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    </svg>
  </div>
</template>
