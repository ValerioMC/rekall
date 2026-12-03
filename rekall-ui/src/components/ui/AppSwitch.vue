<script setup lang="ts">
/** A setting that is on or off. `label` names it to assistive technology; the row beside it shows the words. */
withDefaults(defineProps<{ modelValue: boolean; label: string; describedBy?: string }>(), { describedBy: undefined })

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :aria-label="label"
    :aria-describedby="describedBy"
    class="focus-ring h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors duration-(--motion-quick)"
    :class="modelValue ? 'border-accent bg-accent-soft' : 'border-border-strong bg-surface-raised'"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span
      class="block size-3.5 rounded-full transition-transform duration-(--motion-quick) ease-out"
      :class="modelValue ? 'translate-x-[18px] bg-accent-strong' : 'translate-x-[2px] bg-text-subtle'"
    />
  </button>
</template>
