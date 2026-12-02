<script setup lang="ts">
import { computed } from 'vue'
import { COMPOSITION_SEGMENTS } from '@/features/catalog/lib/composition-segments'
import type { ProjectComposition } from '@/features/catalog/lib/project-composition'

const props = defineProps<{ composition: ProjectComposition }>()

const shown = computed(() => COMPOSITION_SEGMENTS.filter((segment) => props.composition[segment.key] > 0))
const summary = computed(
  () => shown.value.map((segment) => `${props.composition[segment.key]} ${segment.label}`).join(', ') || 'No tasks'
)
</script>

<template>
  <span class="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full border border-border bg-canvas" role="img" :aria-label="summary" :title="summary" data-testid="project-composition">
    <span
      v-for="segment in shown"
      :key="segment.key"
      class="h-full min-w-[3px]"
      :style="{ flexGrow: composition[segment.key], flexBasis: '0%', background: segment.color }"
    />
  </span>
</template>
