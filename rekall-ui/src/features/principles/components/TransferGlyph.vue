<script setup lang="ts">
defineProps<{ direction: 'in' | 'out' }>()
</script>

<template>
  <svg
    class="size-3.5 shrink-0"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M5 14v5h14v-5" />
    <path v-if="direction === 'in'" class="arrow up" d="M12 15V4M8 8l4-4 4 4" />
    <path v-else class="arrow down" d="M12 4v11M8 11l4 4 4-4" />
  </svg>
</template>

<style scoped>
.arrow {
  transition: transform var(--motion-quick) var(--ease-enter);
}

:is(button:not(:disabled), a):hover .up {
  transform: translateY(-1.5px);
}

:is(button:not(:disabled), a):hover .down {
  transform: translateY(1.5px);
}
</style>
