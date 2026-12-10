<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ProjectComponentRow from '@/features/project/components/ProjectComponentRow.vue'
import { componentMatches } from '@/features/project/lib/component-match'
import { groupComponents, groupKeyOf, initiallyOpenKeys } from '@/features/project/lib/component-groups'
import type { ProjectComponent } from '@/features/project/model/project-component'
import type { ProjectComponentId } from '@/model/branded'

/** The components of the knowledge base, grouped by the folder that holds them, each a link to its description, with a filter once there are many. */
const props = defineProps<{
  components: readonly ProjectComponent[]
  selectedId: ProjectComponentId | null
  loading: boolean
  projectFolder: string | null
}>()

const emit = defineEmits<{ add: [] }>()

const FILTER_FROM = 7

const query = ref('')
const chosenOpenKeys = ref<ReadonlySet<string> | null>(null)

const filtering = computed(() => query.value.trim() !== '')
const listed = computed(() => props.components.filter((component) => componentMatches(component, query.value)))
const grouped = computed(() => groupComponents(listed.value, props.projectFolder))
const openKeys = computed<ReadonlySet<string>>(() => {
  if (filtering.value) return new Set(grouped.value.groups.map((group) => group.key))
  return chosenOpenKeys.value ?? initiallyOpenKeys(grouped.value, props.selectedId)
})
const anyGroupOpen = computed(() => grouped.value.groups.some((group) => openKeys.value.has(group.key)))
const canFoldAll = computed(() => grouped.value.groups.length > 1 && !filtering.value)
const countLabel = computed(() => (filtering.value ? `${listed.value.length} of ${props.components.length}` : `${props.components.length}`))

function toggleGroup(key: string): void {
  const next = new Set(openKeys.value)
  if (!next.delete(key)) next.add(key)
  chosenOpenKeys.value = next
}

function toggleAllGroups(): void {
  chosenOpenKeys.value = anyGroupOpen.value ? new Set() : new Set(grouped.value.groups.map((group) => group.key))
}

function holdsSelected(components: readonly ProjectComponent[]): boolean {
  return components.some((component) => component.id === props.selectedId)
}

watch(
  () => props.selectedId,
  (selectedId) => {
    const key = groupKeyOf(grouped.value, selectedId)
    if (chosenOpenKeys.value !== null && key !== null) chosenOpenKeys.value = new Set([...chosenOpenKeys.value, key])
  }
)

watch(
  () => props.projectFolder,
  () => {
    chosenOpenKeys.value = null
    query.value = ''
  }
)
</script>

<template>
  <section class="flex flex-col gap-1" aria-label="Components" data-testid="project-component-rail">
    <div class="sticky top-0 z-10 flex flex-col gap-1 bg-canvas pb-1">
      <div class="flex items-center justify-between gap-2 pl-2.5">
        <h2 class="text-small font-semibold text-text-muted">
          Components
          <span class="ml-1 text-caption font-normal tabular-nums text-text-subtle" data-testid="components-count">{{ countLabel }}</span>
        </h2>
        <div class="flex items-center gap-0.5">
          <button
            v-if="canFoldAll"
            type="button"
            class="focus-ring h-7 cursor-pointer rounded-key px-2 text-caption text-text-muted transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text"
            :title="anyGroupOpen ? 'Fold every group' : 'Open every group'"
            data-testid="components-fold-all"
            @click="toggleAllGroups"
          >
            {{ anyGroupOpen ? 'Fold all' : 'Open all' }}
          </button>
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
      </div>

      <div v-if="components.length >= FILTER_FROM" class="relative">
        <label class="sr-only" for="components-filter">Filter components</label>
        <svg
          class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-text-subtle"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path d="M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm3.6-1.4L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
        </svg>
        <input
          id="components-filter"
          v-model="query"
          type="search"
          autocomplete="off"
          spellcheck="false"
          placeholder="Filter components"
          class="field text-text h-8 w-full rounded-control pl-8 text-small"
          :class="query ? 'pr-7' : 'pr-2.5'"
          data-testid="components-filter"
        />
        <button
          v-if="query"
          type="button"
          class="focus-ring absolute right-1 top-1/2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-key text-text-subtle transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text"
          aria-label="Clear filter"
          data-testid="components-filter-clear"
          @click="query = ''"
        >
          <svg class="size-3" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="m4 4 8 8m0-8-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    </div>

    <div v-if="loading && !components.length" class="flex flex-col gap-1.5 pt-1" role="status" aria-live="polite" aria-busy="true">
      <span class="sr-only">Loading components</span>
      <div v-for="row in 2" :key="row" class="skeleton h-8 rounded-control" />
    </div>

    <p v-else-if="!components.length" class="px-2.5 py-1 text-small text-text-subtle" data-testid="components-none">None recorded.</p>

    <p v-else-if="!listed.length" class="px-2.5 py-1 text-small text-text-subtle" data-testid="components-no-match">
      No component matches “{{ query.trim() }}”.
    </p>

    <ul v-else-if="grouped.groups.length === 1 && !grouped.lone.length" class="flex flex-col gap-px">
      <li v-for="component in grouped.groups[0]?.components" :key="component.id">
        <ProjectComponentRow :component="component" :selected="selectedId === component.id" />
      </li>
    </ul>

    <template v-else>
      <section v-for="group in grouped.groups" :key="group.key" class="flex flex-col" :aria-label="group.label" :data-testid="`component-group-${group.key}`">
        <button
          type="button"
          class="focus-ring flex min-h-7 w-full cursor-pointer items-center gap-1.5 rounded-control border px-1.5 text-left text-small transition-colors duration-(--motion-quick)"
          :class="
            !openKeys.has(group.key) && holdsSelected(group.components)
              ? 'border-border-strong bg-surface-raised text-text'
              : 'border-transparent text-text-muted hover:bg-surface hover:text-text'
          "
          :aria-expanded="openKeys.has(group.key)"
          :data-testid="`component-group-toggle-${group.key}`"
          @click="toggleGroup(group.key)"
        >
          <svg class="size-2.5 shrink-0 transition-transform duration-(--motion-quick)" :class="openKeys.has(group.key) ? '' : '-rotate-90'" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span class="min-w-0 flex-1 truncate" :class="group.key !== '.' ? 'font-mono text-caption' : ''">{{ group.label }}</span>
          <span class="text-caption tabular-nums text-text-subtle">{{ group.components.length }}</span>
        </button>
        <ul v-if="openKeys.has(group.key)" class="mt-0.5 ml-3 flex flex-col gap-px border-l border-border pl-1.5">
          <li v-for="component in group.components" :key="component.id">
            <ProjectComponentRow :component="component" :selected="selectedId === component.id" />
          </li>
        </ul>
      </section>
      <ul v-if="grouped.lone.length" class="mt-1.5 flex flex-col gap-px border-t border-border pt-1.5" data-testid="components-lone">
        <li v-for="{ component, where } in grouped.lone" :key="component.id">
          <ProjectComponentRow :component="component" :selected="selectedId === component.id" :hint="where" />
        </li>
      </ul>
    </template>
  </section>
</template>
