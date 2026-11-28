<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import TreeBranch from '@/components/ui/TreeBranch.vue'
import TreeNode from '@/components/ui/TreeNode.vue'
import { sectionsByKind } from '@/features/connection/lib/connection-filter'
import { CONNECTION_KIND_LABEL, type Connection } from '@/features/connection/model/connection'

/** The tree's branch of connections, grouped by kind. Up and Down move between its connections. */
const props = defineProps<{
  connections: readonly Connection[]
  total: number
  missing: number
  searching: boolean
}>()

const route = useRoute()
const onConnections = computed(() => route.name === 'connections')
const opened = ref(onConnections.value)
const open = computed(() => opened.value || (props.searching && props.connections.length > 0))
const sections = computed(() => sectionsByKind(props.connections))

watch(onConnections, (arrived) => {
  if (arrived) opened.value = true
})

function target(id?: string) {
  return { name: 'connections', params: id ? { id } : {}, query: onConnections.value ? route.query : {} }
}

function moveFocus(event: KeyboardEvent): void {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  const rows = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-connection-id]'))
  const at = rows.indexOf(document.activeElement as HTMLElement)
  if (at === -1) return
  const next = rows[at + (event.key === 'ArrowDown' ? 1 : -1)]
  if (!next) return
  event.preventDefault()
  next.focus()
}
</script>

<template>
  <div class="mt-2.5 border-t border-border pt-2.5" data-testid="connection-branch" @keydown="moveFocus">
    <TreeBranch :to="target()" :selected="onConnections && !route.params.id" :open="open" name="Connections" @toggle="opened = !open">
      <template #label>
        <span class="flex-1 font-semibold">Connections</span>
        <span v-if="missing" class="size-1.5 rounded-full bg-warn" :title="`${missing} without a credential`">
          <span class="sr-only">{{ missing }} without a credential</span>
        </span>
        <span class="text-caption tabular-nums text-text-subtle">{{ total }}</span>
      </template>
      <div v-for="section in sections" :key="section.kind" :data-testid="`connection-group-${section.kind}`">
        <h3 class="pb-0.5 pl-8 pt-2 text-caption font-medium text-text-subtle" data-testid="connection-group-name">
          {{ CONNECTION_KIND_LABEL[section.kind] }}
        </h3>
        <TreeNode
          v-for="connection in section.connections"
          :key="connection.id"
          depth="sub"
          :to="target(connection.id)"
          :selected="onConnections && route.params.id === connection.id"
          :data-connection-id="connection.id"
          data-testid="connection-node"
        >
          <span class="min-w-0 flex-1 truncate">{{ connection.title }}</span>
          <span v-if="!connection.credentialSetAt" class="size-1.5 shrink-0 rounded-full bg-warn" title="No credential">
            <span class="sr-only">No credential</span>
          </span>
        </TreeNode>
      </div>
    </TreeBranch>
  </div>
</template>
