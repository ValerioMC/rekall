<script setup lang="ts">
/** A column head that orders its table when pressed; the arrow shows on the column in use. */
defineProps<{ label: string; active: boolean; ascending: boolean }>()
</script>

<template>
  <button
    type="button"
    class="focus-ring inline-flex items-center gap-1 whitespace-nowrap rounded-key text-caption transition-colors duration-(--motion-quick) hover:text-text"
    :class="active ? 'text-text' : 'text-text-subtle'"
    :aria-pressed="active"
  >
    {{ label }}
    <svg
      v-if="active"
      class="size-2.5 transition-transform duration-(--motion-quick)"
      :class="ascending && 'rotate-180'"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      :data-direction="ascending ? 'ascending' : 'descending'"
    >
      <path d="m4 6.5 4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </button>
</template>
