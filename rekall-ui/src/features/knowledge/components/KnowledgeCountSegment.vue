<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import { useKnowledgeStream } from '@/features/knowledge/composables/useKnowledgeStream'
import { changesDestination } from '@/features/knowledge/lib/changes-destination'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { asProjectId } from '@/model/branded'

/** The header's knowledge segment: how many proposed changes wait across the projects, and the way to them. */
const store = useKnowledgeChangesStore()
const route = useRoute()

const label = computed(() => `${store.total} knowledge ${store.total === 1 ? 'change' : 'changes'} waiting`)

function destination(): string {
  const shown = route.name === 'project-detail' ? asProjectId(String(route.params.id)) : null
  return changesDestination(store.waitingProjects, shown)
}

function reload(): void {
  void store.loadCounts().catch(() => undefined)
}

useKnowledgeStream(reload)
onMounted(reload)
</script>

<template>
  <template v-if="store.total">
    <span class="h-4 w-px bg-border" aria-hidden="true" />
    <RouterLink v-slot="{ href, navigate }" :to="destination()" custom>
      <a :href="href" class="status-segment focus-ring shrink-0 text-text-muted hover:text-text @max-[30rem]:w-7 @max-[30rem]:justify-center @max-[30rem]:px-0" :title="label" :aria-label="label" data-testid="knowledge-count" @click="navigate">
        <KnowledgeGlyph shape="BOOK" class="size-3.5" />
        <span class="font-mono tabular-nums @max-[30rem]:sr-only">{{ store.total }}</span>
      </a>
    </RouterLink>
  </template>
</template>
