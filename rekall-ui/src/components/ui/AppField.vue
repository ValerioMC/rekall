<script setup lang="ts">
import { useId } from 'vue'

withDefaults(
  defineProps<{ label: string; hint?: string; required?: boolean; optional?: boolean; error?: string | null }>(),
  { hint: undefined, required: false, optional: false, error: null }
)

const id = useId()
const describedBy = `${id}-description`
</script>

<template>
  <div class="mb-4">
    <label :for="id" class="mb-1.5 flex items-center gap-1 text-small font-medium text-text-muted">
      {{ label }}
      <span v-if="required" class="text-accent" aria-hidden="true">*</span>
      <span v-if="required" class="sr-only">required</span>
      <span v-if="optional" class="ml-auto text-caption font-normal text-text-subtle">Optional</span>
    </label>

    <slot :field-id="id" :described-by="hint || error ? describedBy : undefined" />

    <p v-if="error" :id="describedBy" class="mt-1.5 text-caption text-danger" role="alert">
      {{ error }}
    </p>
    <p v-else-if="hint" :id="describedBy" class="mt-1.5 text-caption text-text-subtle">{{ hint }}</p>
  </div>
</template>
