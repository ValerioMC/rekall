<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import type { ProjectComponent } from '@/features/project/model/project-component'

/** One component of the rail, a link to its description; `hint` names the folder of a component that is listed outside any group. */
const props = defineProps<{
  component: ProjectComponent
  selected: boolean
  hint?: string
}>()

const path = computed(() => knowledgePath(props.component.projectId, { view: 'component', componentId: props.component.id, history: false }))
</script>

<template>
  <RouterLink v-slot="{ href, navigate }" :to="path" custom>
    <a
      :href="href"
      class="focus-ring flex min-h-8 items-center gap-2.5 rounded-control border px-2.5 py-1 text-body transition-colors duration-(--motion-quick)"
      :class="selected ? 'border-border-strong bg-surface-raised text-text' : 'border-transparent text-text-muted hover:bg-surface hover:text-text'"
      :aria-current="selected ? 'page' : undefined"
      :title="component.summary || undefined"
      :data-testid="`component-row-${component.id}`"
      @click="navigate"
    >
      <svg class="size-3.5 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 1.8 13.8 5v6L8 14.2 2.2 11V5ZM2.2 5 8 8.2 13.8 5M8 8.2v6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span class="min-w-0 flex-1 truncate" data-testid="component-row-name">{{ component.name }}</span>
      <span v-if="hint" class="max-w-2/5 truncate text-caption text-text-subtle" data-testid="component-row-hint">{{ hint }}</span>
    </a>
  </RouterLink>
</template>
