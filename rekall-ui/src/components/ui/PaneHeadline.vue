<script setup lang="ts">
/** The first line of a pane: what is in view, a line about it and what can be done with it. */
defineProps<{ title: string }>()
</script>

<template>
  <header class="flex flex-wrap items-center gap-x-3.5 gap-y-3">
    <slot name="mark" />
    <div class="min-w-0 flex-[1_1_280px]">
      <h1 class="truncate text-heading font-medium text-text" :title="title" data-testid="pane-title">{{ title }}</h1>
      <div v-if="$slots.default" class="max-w-[70ch] text-body text-text-subtle">
        <slot />
      </div>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
