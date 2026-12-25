<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import ManageSets from './ManageSets.vue'
import ManageTopics from './ManageTopics.vue'
import { countByTopic } from '@/features/principles/lib/places'
import { setsOf } from '@/features/principles/lib/principle-library'
import type { PrincipleLanguage, PrincipleTopic } from '@/features/principles/model/principles'

const props = defineProps<{ languages: readonly PrincipleLanguage[]; topics: readonly PrincipleTopic[] }>()

const counts = computed(() => countByTopic(props.languages.flatMap(setsOf).flatMap((set) => set.principles)))
</script>

<template>
  <div data-testid="manage-library">
    <p class="mb-2.5 flex items-center gap-1.5 text-small text-text-subtle">
      <RouterLink :to="{ name: 'principles' }" class="focus-ring rounded-key hover:text-text">All principles</RouterLink>
      <span aria-hidden="true">›</span>
      <span>Manage</span>
    </p>
    <div class="columns">
      <ManageSets :languages="languages" />
      <ManageTopics :topics="topics" :counts="counts" />
    </div>
  </div>
</template>

<style scoped>
.columns {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  align-items: start;
  gap: 20px;
}

@container principles (width < 70rem) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
