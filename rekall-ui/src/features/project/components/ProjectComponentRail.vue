<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { componentMatches } from '@/features/project/lib/component-match'
import type { ProjectComponent } from '@/features/project/model/project-component'
import type { ProjectComponentId } from '@/model/branded'

/** The components of the knowledge base, each a link to its description, with a filter once there are many. */
const props = defineProps<{
  components: readonly ProjectComponent[]
  selectedId: ProjectComponentId | null
  loading: boolean
}>()

const emit = defineEmits<{ add: [] }>()

const FILTER_FROM = 7

const query = ref('')
const listed = computed(() => props.components.filter((component) => componentMatches(component, query.value)))

function pathOf(component: ProjectComponent): string {
  return knowledgePath(component.projectId, { view: 'component', componentId: component.id, history: false })
}
</script>

<template>
  <section class="flex flex-col gap-1" aria-label="Components" data-testid="project-component-rail">
    <div class="flex items-center justify-between gap-2 pl-2.5">
      <h2 class="text-small font-semibold text-text-muted">Components</h2>
      <button
        type="button"
        class="focus-ring grid size-7 cursor-pointer place-items-center rounded-key text-text-muted transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text"
        aria-label="Add a component"
        title="Add a component"
        data-testid="rail-add-component"
        @click="emit('add')"
      >
        <svg class="size-3.5" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M7 2.5v9M2.5 7h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <div v-if="components.length >= FILTER_FROM">
      <label class="sr-only" for="components-filter">Filter components</label>
      <input
        id="components-filter"
        v-model="query"
        type="search"
        autocomplete="off"
        spellcheck="false"
        placeholder="Filter"
        class="field text-text h-8 w-full rounded-control px-2.5 text-small"
        data-testid="components-filter"
      />
    </div>

    <div v-if="loading && !components.length" class="flex flex-col gap-1.5 pt-1" role="status" aria-live="polite" aria-busy="true">
      <span class="sr-only">Loading components</span>
      <div v-for="row in 2" :key="row" class="skeleton h-8 rounded-control" />
    </div>

    <p v-else-if="!components.length" class="px-2.5 py-1 text-small text-text-subtle" data-testid="components-none">None recorded.</p>

    <p v-else-if="!listed.length" class="px-2.5 py-1 text-small text-text-subtle" data-testid="components-no-match">
      No component matches “{{ query.trim() }}”.
    </p>

    <ul v-else class="flex flex-col gap-px">
      <li v-for="component in listed" :key="component.id">
        <RouterLink v-slot="{ href, navigate }" :to="pathOf(component)" custom>
          <a
            :href="href"
            class="focus-ring flex min-h-8 items-center gap-2.5 rounded-control border px-2.5 py-1 text-body transition-colors duration-(--motion-quick)"
            :class="selectedId === component.id ? 'border-border-strong bg-surface-raised text-text' : 'border-transparent text-text-muted hover:bg-surface hover:text-text'"
            :aria-current="selectedId === component.id ? 'page' : undefined"
            :title="component.summary || undefined"
            :data-testid="`component-row-${component.id}`"
            @click="navigate"
          >
            <svg class="size-3.5 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M8 1.8 13.8 5v6L8 14.2 2.2 11V5ZM2.2 5 8 8.2 13.8 5M8 8.2v6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <span class="min-w-0 flex-1 truncate" data-testid="component-row-name">{{ component.name }}</span>
          </a>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>
