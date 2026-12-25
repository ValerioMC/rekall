<script setup lang="ts">
import type { TextRun } from '@/features/principles/lib/text-comparison'

defineProps<{ runs: readonly TextRun[] }>()
</script>

<template>
  <span v-if="runs.length === 0" class="text">No text. The title is the whole rule.</span>
  <span v-else class="text"><component
    :is="run.marked ? 'mark' : 'span'"
    v-for="(run, index) in runs"
    :key="index"
  ><code v-if="run.code">{{ run.text }}</code><template v-else>{{ run.text }}</template></component></span>
</template>

<style scoped>
.text {
  flex: 1;
  overflow-wrap: anywhere;
  font-size: var(--text-small);
  line-height: 1.55;
  white-space: pre-wrap;
  text-wrap: pretty;
}

mark {
  padding: 1px 2px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--color-border-strong) 60%, transparent);
  color: var(--color-text);
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
</style>
