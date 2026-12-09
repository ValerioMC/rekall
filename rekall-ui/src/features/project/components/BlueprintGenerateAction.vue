<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import { useKnowledgeSessions } from '@/features/knowledge/composables/useKnowledgeSessions'
import type { Project } from '@/features/catalog/model/catalog'

/** Opens a session that writes the blueprint from the repository and proposes it for review. */
const props = defineProps<{ project: Project }>()

const { refusal, launching, generateBlueprint } = useKnowledgeSessions(() => props.project)
</script>

<template>
  <span class="inline-flex" :title="refusal ?? 'Read the repository and propose a blueprint for your review'" data-testid="blueprint-generate-frame">
    <AppButton
      variant="quiet"
      size="sm"
      :disabled="refusal !== null"
      :loading="launching"
      :aria-describedby="refusal ? 'blueprint-generate-reason' : undefined"
      data-testid="blueprint-generate"
      @click="generateBlueprint"
    >
      <svg viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2 9.5 6.5 13.8 8 9.5 9.5 8 13.8 6.5 9.5 2.2 8 6.5 6.5Z" /></svg>
      Generate
    </AppButton>
    <span v-if="refusal" id="blueprint-generate-reason" class="sr-only">{{ refusal }}</span>
  </span>
</template>
