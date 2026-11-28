<script setup lang="ts">
export type Figure = Readonly<{ label: string; value: string; tone?: 'review' | 'running' }>

/** The numbers of what a pane shows, side by side in one strip. */
defineProps<{ figures: readonly Figure[] }>()
</script>

<template>
  <dl class="flex flex-wrap gap-x-12 gap-y-3.5 rounded-card border border-border bg-surface px-4 py-3.5" data-testid="figure-strip">
    <div v-for="figure in figures" :key="figure.label">
      <dt class="text-caption font-medium text-text-subtle">{{ figure.label }}</dt>
      <dd
        class="whitespace-nowrap text-display font-medium leading-tight tabular-nums"
        :class="{ 'text-accent-strong': figure.tone === 'review', 'text-session-strong': figure.tone === 'running', 'text-text': !figure.tone }"
      >
        {{ figure.value }}
      </dd>
    </div>
  </dl>
</template>
