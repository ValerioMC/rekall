<script setup lang="ts">
import { computed } from 'vue'
import { codeRuns } from '@/features/diagram/lib/inline-code'

/** One line of an explanation, its `code` set in the code face. */
const props = defineProps<{ text: string }>()

const runs = computed(() => codeRuns(props.text))
</script>

<template>
  <template v-for="(run, index) in runs" :key="index"><code v-if="run.code" class="prose-code">{{ run.text }}</code><template v-else>{{ run.text }}</template></template>
</template>

<style scoped>
.prose-code {
  padding: 0 3px;
  border-radius: var(--radius-key);
  background: var(--color-surface-raised);
  font-family: var(--font-mono);
  font-size: 0.92em;
  color: var(--color-text);
}
</style>
