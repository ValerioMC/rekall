<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <header class="flex flex-wrap items-center gap-x-3.5 gap-y-3">
    <slot name="mark" />
    <div class="min-w-0 flex-[1_1_280px]">
      <div class="flex items-baseline gap-3.5">
        <h1 class="min-w-0 flex-1 truncate text-heading font-medium text-text" :title="title" data-testid="pane-title">{{ title }}</h1>
        <slot name="status" />
      </div>
      <div v-if="$slots.default" class="max-w-[70ch] text-body text-text-subtle">
        <slot />
      </div>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
