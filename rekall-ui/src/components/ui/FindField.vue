<script setup lang="ts">
/** The field at the top of a tree that narrows what it lists. */
defineProps<{ placeholder: string; label: string }>()

const needle = defineModel<string>({ required: true })
</script>

<template>
  <label class="field flex h-(--spacing-control) items-center gap-2 rounded-control px-2.5 text-text-subtle">
    <svg class="size-3.5 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" stroke="currentColor" stroke-width="1.5" />
      <path d="m10.5 10.5 3.5 3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
    </svg>
    <input
      v-model="needle"
      type="search"
      class="min-w-0 flex-1 bg-transparent text-small text-text outline-none placeholder:text-text-subtle"
      :placeholder="placeholder"
      :aria-label="label"
      data-testid="tree-find"
    />
  </label>
</template>
