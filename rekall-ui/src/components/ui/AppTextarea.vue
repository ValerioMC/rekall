<script setup lang="ts">
withDefaults(
  defineProps<{
    modelValue: string | null
    id?: string
    describedBy?: string
    placeholder?: string
    rows?: number
    /** Free prose in the body face instead of the code face. */
    prose?: boolean
  }>(),
  { id: undefined, describedBy: undefined, placeholder: '', rows: 6, prose: false }
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <textarea
    :id="id"
    :value="modelValue ?? ''"
    :placeholder="placeholder"
    :rows="rows"
    :aria-describedby="describedBy"
    spellcheck="false"
    class="field text-text w-full resize-y rounded-control p-3 leading-relaxed"
    :class="prose ? 'text-body' : 'font-mono text-small'"
    @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
  />
</template>
