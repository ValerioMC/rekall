<script setup lang="ts">
import KnowledgeSwitch from '@/features/knowledge/components/KnowledgeSwitch.vue'
import { useConsoleStore } from '@/stores/console.store'
import type { Project } from '@/features/catalog/model/catalog'

/** What sessions propose to the project's knowledge base, and whether what they write waits for a person. */
defineProps<{ project: Project }>()

const store = useConsoleStore()
</script>

<template>
  <section class="flex flex-col gap-5" aria-label="Knowledge" data-testid="settings-knowledge">
    <KnowledgeSwitch
      :model-value="project.knowledgeProposals"
      label="Propose knowledge when a session finishes"
      :save="(enabled) => store.saveProjectKnowledgeProposals(project.id, enabled)"
      data-testid="knowledge-proposals-switch"
    >
      Before it writes the wrapup, a session reads what the knowledge base already says and proposes what the task adds.
      You accept or reject each change.
    </KnowledgeSwitch>
    <KnowledgeSwitch
      :model-value="project.reviewSessionWrites"
      label="Review what sessions write"
      :save="(enabled) => store.saveProjectReviewSessionWrites(project.id, enabled)"
      data-testid="review-session-writes-switch"
    >
      Pages and components a session writes when you ask (Autoconfigure, a page request, a folder scan) wait in Waiting
      changes instead of being saved at once.
    </KnowledgeSwitch>
  </section>
</template>
