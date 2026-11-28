<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import TreeNode from '@/components/ui/TreeNode.vue'
import CompanyBranch from '@/features/catalog/components/tree/CompanyBranch.vue'
import { useCompanyInView } from '@/features/catalog/composables/useCompanyInView'
import { useProjectWork } from '@/features/catalog/composables/useProjectWork'
import { companyBranches } from '@/features/catalog/lib/catalog-tree'
import { matchesStatusChoice } from '@/features/catalog/lib/project-filter'
import ConnectionTreeBranch from '@/features/connection/components/ConnectionTreeBranch.vue'
import { connectionsMatching } from '@/features/connection/lib/connection-filter'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useConsoleStore } from '@/stores/console.store'
import type { CompanyId } from '@/model/branded'

/** Everything the catalog screens can show: all projects, each company with its projects, and the connections. */
const props = defineProps<{ needle: string }>()

const store = useConsoleStore()
const connections = useConnectionsStore()
const route = useRoute()
const companyInView = useCompanyInView()
const { figuresOf } = useProjectWork()

const folded = ref<ReadonlySet<CompanyId>>(new Set())

const searching = computed(() => props.needle.trim() !== '')
const branches = computed(() => companyBranches(store.companies, figuresOf(store.projects), props.needle))
const foundConnections = computed(() => connectionsMatching(connections.connections, props.needle))
const projectCount = computed(() => store.projects.filter((project) => matchesStatusChoice(project, 'ALL')).length)
const missingCredentials = computed(() => connections.connections.filter((connection) => !connection.credentialSetAt).length)
const nothingFound = computed(() => searching.value && !branches.value.length && !foundConnections.value.length)

function toggle(id: CompanyId): void {
  const next = new Set(folded.value)
  if (!next.delete(id)) next.add(id)
  folded.value = next
}
</script>

<template>
  <TreeNode v-if="!searching" to="/projects" :selected="route.name === 'projects'" data-testid="all-projects-node">
    <span class="flex-1 font-semibold">All projects</span>
    <span class="text-caption tabular-nums text-text-subtle">{{ projectCount }}</span>
  </TreeNode>
  <CompanyBranch
    v-for="branch in branches"
    :key="branch.company.id"
    :branch="branch"
    :open="searching || !folded.has(branch.company.id)"
    :selected="companyInView?.id === branch.company.id"
    @toggle="toggle(branch.company.id)"
  />
  <ConnectionTreeBranch
    v-if="!searching || foundConnections.length"
    :connections="foundConnections"
    :total="connections.connections.length"
    :missing="missingCredentials"
    :searching="searching"
  />
  <p v-if="nothingFound" class="px-2.5 py-9 text-center text-text-subtle" data-testid="tree-nothing">Nothing matches “{{ needle }}”.</p>
</template>
