<script setup lang="ts">
defineProps<{ name: string }>()

const emit = defineEmits<{ edit: [] }>()
</script>

<template>
  <button
    type="button"
    class="focus-ring grid size-7 shrink-0 cursor-pointer place-items-center rounded-key text-text-muted transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text"
    :aria-label="`Edit ${name}`"
    title="Edit"
    data-testid="entry-edit"
    @click="emit('edit')"
  >
    <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="m3 13 .7-3L11 2.7 13.3 5 6 12.3ZM9.5 4.2l2.3 2.3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </button>
</template>
