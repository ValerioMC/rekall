<script setup lang="ts" generic="Value extends string">
export type SegmentOption<Value extends string> = Readonly<{ value: Value; label: string; count?: number }>

/** A short choice between a few named states, one always on, as keys in a well. `sm` sits beside small buttons. */
const props = withDefaults(
  defineProps<{
    options: readonly SegmentOption<Value>[]
    label: string
    size?: 'sm' | 'md'
    disabled?: boolean
    firstApart?: boolean
  }>(),
  { size: 'md', disabled: false, firstApart: false }
)

const selected = defineModel<Value>({ required: true })

function faceOf(value: Value): string {
  const isSelected = selected.value === value
  if (props.disabled) return isSelected ? 'text-text-subtle inset-ring inset-ring-border' : 'text-text-subtle'
  return isSelected ? 'cursor-pointer bg-surface-raised text-text shadow-key' : 'cursor-pointer text-text-muted hover:text-text'
}
</script>

<template>
  <div
    class="inline-flex w-fit shrink-0 gap-0.5 rounded-control border border-border bg-surface p-0.5"
    :class="size === 'sm' ? 'h-7' : 'h-(--spacing-control)'"
    role="group"
    :aria-label="label"
  >
    <button
      v-for="(option, index) in options"
      :key="option.value"
      type="button"
      class="focus-ring flat-control-feedback inline-flex h-full items-center gap-1.5 rounded-key px-3 text-small disabled:cursor-not-allowed"
      :class="[faceOf(option.value), { 'set-apart': firstApart && index === 0 }]"
      :disabled="disabled"
      :aria-pressed="selected === option.value"
      :data-testid="`segment-${option.value}`"
      @click="selected = option.value"
    >
      {{ option.label }}
      <span
        v-if="option.count !== undefined"
        class="font-mono text-micro tabular-nums"
        :class="selected === option.value && !disabled ? 'text-accent' : 'text-text-subtle'"
      >
        {{ option.count }}
      </span>
    </button>
  </div>
</template>

<style scoped>
.set-apart {
  position: relative;
  margin-right: 0.375rem;
}

.set-apart::after {
  content: '';
  position: absolute;
  top: 0.3125rem;
  bottom: 0.3125rem;
  right: -0.25rem;
  width: 1px;
  background: var(--color-border-strong);
}
</style>
