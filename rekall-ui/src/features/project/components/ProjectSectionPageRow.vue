<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import type { ProjectSection } from '@/features/project/model/project-section'

/** One page in the rail, as a link to it. Draggable, so a person can move it within or between areas. */
const props = defineProps<{ section: ProjectSection; selected: boolean; changed: boolean; dragged: boolean; trial?: boolean }>()

const emit = defineEmits<{ dragStart: [event: DragEvent]; dragEnd: [] }>()

const path = computed(() => knowledgePath(props.section.projectId, { view: 'page', pageId: props.section.id, history: false }))
</script>

<template>
  <RouterLink v-slot="{ href, navigate }" :to="path" custom>
    <a
      :href="href"
      draggable="true"
      class="focus-ring flex min-h-8 w-full items-center gap-2 rounded-control border px-2.5 py-1 text-body transition-colors duration-(--motion-quick)"
      :class="[
        selected ? 'border-border-strong bg-surface-raised text-text' : 'border-transparent text-text-muted hover:bg-surface hover:text-text',
        dragged && 'opacity-40'
      ]"
      :aria-current="selected ? 'page' : undefined"
      :data-testid="`rail-section-${section.id}`"
      @click="navigate"
      @dragstart="emit('dragStart', $event)"
      @dragend="emit('dragEnd')"
    >
      <span class="min-w-0 flex-1 truncate">{{ section.title }}</span>
      <span v-if="changed" class="text-text-muted" title="A change to this page is waiting" data-testid="rail-section-changed">
        <KnowledgeGlyph shape="CHANGES" class="size-3.5" />
        <span class="sr-only">A change to this page is waiting</span>
      </span>
      <span v-if="trial" class="text-session-strong" title="A restructure on trial changed this page" data-testid="rail-section-trial">
        <KnowledgeGlyph shape="HISTORY" class="size-3.5" />
        <span class="sr-only">A restructure on trial changed this page</span>
      </span>
    </a>
  </RouterLink>
</template>
