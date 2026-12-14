<script setup lang="ts">
import { computed } from 'vue'
import GlossaryTerm from './GlossaryTerm.vue'
import { plainRuns, type ProseRun } from '@/features/diagram/lib/walkthrough/glossary'

/** One line of an explanation, its `code` set in the code face; given `runs`, the terms they mark open their definition. */
const props = defineProps<{ text: string; runs?: readonly ProseRun[] }>()

const shown = computed(() => props.runs ?? plainRuns(props.text))
</script>

<template>
  <template v-for="(run, index) in shown" :key="index"><GlossaryTerm v-if="run.term" :term="run.term" :text="run.text" :code="run.code" /><code v-else-if="run.code" class="prose-code">{{ run.text }}</code><template v-else>{{ run.text }}</template></template>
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
