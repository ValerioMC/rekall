<script setup lang="ts">
/** The small drawn mark in the thread's left column: what kind of moment a line is. */
defineProps<{ name: string }>()
</script>

<template>
  <svg class="size-4 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <template v-if="name === 'start'">
      <circle cx="8" cy="8" r="5.5" />
      <circle cx="8" cy="8" r="1.6" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="name === 'claim'">
      <circle cx="8" cy="8" r="5.5" stroke-dasharray="2.6 2.2" />
      <path d="m5.6 8.2 1.7 1.7 3.2-3.5" />
    </template>
    <template v-else-if="name === 'accept'">
      <circle cx="8" cy="8" r="5.6" fill="currentColor" stroke="none" />
      <path d="m5.6 8.2 1.7 1.7 3.2-3.5" stroke="var(--color-canvas)" stroke-width="1.7" />
    </template>
    <template v-else-if="name === 'back'">
      <path d="M6.4 3.6 3.2 6.8l3.2 3.2" />
      <path d="M3.4 6.8h5.3a3.6 3.6 0 0 1 0 7.2H6.6" />
    </template>
    <path v-else-if="name === 'decision'" d="M8 2.4 13.6 8 8 13.6 2.4 8Z" />
    <template v-else-if="name === 'fork'">
      <circle cx="4.5" cy="3.6" r="1.6" />
      <circle cx="4.5" cy="12.4" r="1.6" />
      <circle cx="11.5" cy="6.2" r="1.6" />
      <path d="M4.5 5.2v5.6M11.5 7.8c0 2.6-7 1.4-7 3" />
    </template>
    <template v-else-if="name === 'shield'">
      <path d="M8 1.9 13 3.7v4c0 3-2.1 5.1-5 6.1-2.9-1-5-3.1-5-6.1v-4Z" />
      <path d="m5.9 8 1.5 1.5 2.7-2.9" />
    </template>
    <template v-else-if="name === 'wrap'">
      <path d="M4 2h5.4L12 4.6V14H4Z" />
      <path d="M9.2 2v3H12M6.2 8h3.6M6.2 10.6h3.6" />
    </template>
    <template v-else-if="name === 'term'">
      <rect x="2.2" y="3" width="11.6" height="10" rx="1.5" />
      <path d="m5 6.6 2 1.6-2 1.6M8.6 10h2.6" />
    </template>
    <template v-else-if="name === 'user'">
      <circle cx="8" cy="5.8" r="2.4" />
      <path d="M3.4 13.2c.5-2.4 2.3-3.6 4.6-3.6s4.1 1.2 4.6 3.6" />
    </template>
    <path v-else-if="name === 'actions'" d="M3.6 4.6h8.8M3.6 8h8.8M3.6 11.4h5" />
    <path v-else-if="name === 'chat'" d="M2.6 3.2h10.8v7.4H8.8L6 13V10.6H2.6Z" />
  </svg>
</template>
