<script setup lang="ts">
/** A titled section of a pane: a hairline card whose heading row also holds the section's own controls. */
withDefaults(defineProps<{ title?: string }>(), { title: undefined })
</script>

<template>
  <section class="min-w-0 overflow-hidden rounded-card border border-border bg-surface">
    <header v-if="title || $slots.header" class="flex min-h-12 flex-wrap items-center gap-2.5 border-b border-border px-3 py-2">
      <h2 v-if="title" class="flex-1 text-title font-semibold text-text">{{ title }}</h2>
      <slot name="header" />
    </header>
    <slot />
  </section>
</template>
