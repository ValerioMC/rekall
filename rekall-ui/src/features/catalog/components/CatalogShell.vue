<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import FindField from '@/components/ui/FindField.vue'
import TreeShell from '@/components/shell/TreeShell.vue'
import CatalogTree from '@/features/catalog/components/tree/CatalogTree.vue'
import CatalogTreeFoot from '@/features/catalog/components/tree/CatalogTreeFoot.vue'
import { companyAnchor } from '@/features/catalog/model/catalog'
import { useCompanyInView } from '@/features/catalog/composables/useCompanyInView'
import ConnectionSheetHost from '@/features/connection/components/ConnectionSheetHost.vue'
import { useConnectionStream } from '@/features/connection/composables/useConnectionStream'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConsoleStore } from '@/stores/console.store'

/** Projects, companies and connections: one tree that stays while the pane beside it follows the address. */
const store = useConsoleStore()
const connections = useConnectionsStore()
const route = useRoute()
const company = useCompanyInView()
const { run } = useAsyncAction()

const needle = ref('')

/** What the `/rk` field reads: the anchor of the project or company in view. */
const anchor = computed(() => {
  if (company.value) return companyAnchor(company.value.name)
  if (route.name !== 'project-summary') return ''
  return store.projects.find((project) => project.id === route.params.id)?.anchor ?? ''
})

/** The connections pane reads its own list again on a change, so the shell does so only for the other panes. */
function reloadForOtherPanes(): void {
  if (route.name !== 'connections') void run(() => connections.load())
}

onMounted(() => void run(() => connections.ensureLoaded()))
useConnectionStream(reloadForOtherPanes)
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <TreeShell tree-label="Navigator" :anchor="anchor">
      <template #tree-top>
        <FindField v-model="needle" placeholder="Find a company, project or connection" label="Find a company, project or connection" />
      </template>
      <template #tree>
        <CatalogTree :needle="needle" />
      </template>
      <template #tree-foot>
        <CatalogTreeFoot />
      </template>
      <router-view v-slot="{ Component, route: paneRoute }">
        <Transition name="route-pane" @leave="(_element, done) => done()">
          <component :is="Component" :key="paneRoute.name === 'connections' ? 'connections' : paneRoute.path" />
        </Transition>
      </router-view>
    </TreeShell>
    <ConnectionSheetHost />
  </div>
</template>
