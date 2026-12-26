<script setup lang="ts">
defineProps<{ title?: string; description?: string; flush?: boolean }>()
</script>

<template>
  <section class="min-w-0 overflow-hidden rounded-card border border-border bg-surface shadow-[var(--shadow-raised)]" data-testid="form-panel">
    <header v-if="title" class="flex items-baseline gap-3 border-b border-border px-5 py-3">
      <h2 class="text-title font-semibold tracking-[-0.01em] text-text">{{ title }}</h2>
      <p v-if="description" class="text-small text-text-subtle">{{ description }}</p>
    </header>
    <div :class="title || flush ? '' : 'p-5'">
      <slot />
    </div>
  </section>
</template>
