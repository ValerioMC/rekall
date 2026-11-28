<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { RouterLink } from 'vue-router'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { relativeTime } from '@/common/format/relative-time'
import type { Project } from '@/features/catalog/model/catalog'

/** Where a project lives and what it reaches. */
const props = defineProps<{ project: Project }>()

const connections = useConnectionsStore()
const { run } = useAsyncAction()
const bindings = computed(() => connections.projectConnectionsOf(props.project.id))

function loadBindings(): void {
  void run(() => connections.loadProject(props.project.id))
}

onMounted(loadBindings)
watch(() => props.project.id, loadBindings)
</script>

<template>
  <PaneBlock title="About">
    <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 px-4 py-3.5 text-small">
      <dt class="text-text-subtle">Folder</dt>
      <dd class="truncate font-mono text-caption text-text" :title="project.repoFolder ?? undefined">{{ project.repoFolder ?? 'None set' }}</dd>
      <dt class="text-text-subtle">Task key</dt>
      <dd class="font-mono text-caption text-text">{{ project.taskKey }}</dd>
      <dt class="text-text-subtle">Connections</dt>
      <dd class="flex flex-wrap gap-2" data-testid="project-bindings">
        <RouterLink
          v-for="binding in bindings"
          :key="binding.id"
          :to="{ name: 'connections', params: { id: binding.connectionId } }"
          class="focus-ring key-slate inline-flex h-7 items-center rounded-control px-2.5 text-caption"
        >
          {{ binding.label }}
        </RouterLink>
        <span v-if="!bindings.length" class="text-text-subtle">None bound</span>
      </dd>
      <dt class="text-text-subtle">Updated</dt>
      <dd class="text-text">{{ relativeTime(project.updatedAt) }}</dd>
    </dl>
  </PaneBlock>
</template>
