<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import PaneHeadline from '@/components/ui/PaneHeadline.vue'
import ConnectionDeleteDialog from '@/features/connection/components/ConnectionDeleteDialog.vue'
import ConnectionDetail from '@/features/connection/components/ConnectionDetail.vue'
import ConnectionEmptyState from '@/features/connection/components/ConnectionEmptyState.vue'
import ConnectionFilterBar from '@/features/connection/components/ConnectionFilterBar.vue'
import ConnectionsTable from '@/features/connection/components/ConnectionsTable.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConnectionStream } from '@/features/connection/composables/useConnectionStream'
import { useConnectionsRoute } from '@/features/connection/composables/useConnectionsRoute'
import { useFocusReturn } from '@/features/connection/composables/useFocusReturn'
import { changeAnnouncement } from '@/features/connection/lib/connection-changes'
import {
  CONNECTION_STATUS_LABEL,
  activeFilterCount,
  filterConnections
} from '@/features/connection/lib/connection-filter'
import { sortedByKind } from '@/features/connection/lib/connection-order'
import { returnLabelOf } from '@/features/connection/lib/connection-route'
import { CONNECTION_KIND_LABEL } from '@/features/connection/model/connection'
import { useConnectionSheetStore } from '@/features/connection/store/connectionSheet.store'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useConsoleStore } from '@/stores/console.store'
import type { Connection } from '@/features/connection/model/connection'
import type { ConnectionId } from '@/model/branded'

/**
 * The pane where every connection is configured once: a table of the accounts and servers projects
 * reach, or the one the address names. The URL holds the selection and the filters.
 */
const store = useConnectionsStore()
const consoleStore = useConsoleStore()
const sheet = useConnectionSheetStore()
const { run } = useAsyncAction()
const { selectedId, filter, returnTo, select, setFilter, clearFilters } = useConnectionsRoute()
const dialogFocus = useFocusReturn()

const loadFailed = ref(false)
const announcement = ref('')
const deleting = ref<Connection | null>(null)
const detailPane = ref<InstanceType<typeof ConnectionDetail> | null>(null)

const visible = computed(() => sortedByKind(filterConnections(store.connections, filter.value)))
const selected = computed(() => (selectedId.value ? store.connectionById(selectedId.value) : null))
const notFound = computed(() => store.loaded && selectedId.value !== null && selected.value === null)
const showSkeleton = computed(() => !store.loaded && !loadFailed.value)
const filtered = computed(() => activeFilterCount(filter.value) > 0)
const companies = computed(() =>
  consoleStore.companies.map((company) => ({ id: company.id, name: company.name, logoImageVersion: company.logoImageVersion ?? null }))
)
const newConnectionCompanies = computed(() => (filter.value.companyId ? [filter.value.companyId] : []))
const backLabel = computed(() =>
  returnTo.value
    ? returnLabelOf(returnTo.value, new Map(consoleStore.projects.map((project) => [project.id as string, project.title])))
    : null
)
const filteredCompanyName = computed(
  () => companies.value.find((company) => company.id === filter.value.companyId)?.name ?? null
)
const filterSummary = computed(() =>
  [
    filter.value.companyId ? `company ${filteredCompanyName.value ?? 'unknown'}` : null,
    filter.value.kind ? `kind ${CONNECTION_KIND_LABEL[filter.value.kind]}` : null,
    filter.value.status ? `status ${CONNECTION_STATUS_LABEL[filter.value.status]}` : null
  ]
    .filter((part): part is string => part !== null)
    .join(', ')
)

async function load(): Promise<void> {
  loadFailed.value = false
  const read = await run(async () => {
    await store.load()
    return true
  })
  if (read === null) loadFailed.value = true
}

onMounted(load)

useConnectionStream(async () => {
  const before = store.connections
  await load()
  announcement.value = changeAnnouncement(before, store.connections)
  await detailPane.value?.refresh()
})

watch(
  [() => sheet.credentialWanted, selected, detailPane],
  async ([wanted, shown, pane]) => {
    if (!wanted || shown?.id !== wanted || !pane) return
    await nextTick()
    pane.focusCredential()
    sheet.credentialAsked()
  },
  { flush: 'post' }
)

function askDelete(): void {
  dialogFocus.remember()
  deleting.value = selected.value
}

function keepConnection(): void {
  deleting.value = null
  dialogFocus.restore()
}

async function focusNode(id: ConnectionId | null): Promise<void> {
  await nextTick()
  const node = id ? document.querySelector<HTMLElement>(`[data-connection-id="${id}"]`) : null
  node?.focus()
}

async function confirmDelete(): Promise<void> {
  const connection = deleting.value
  if (!connection) return
  const order = visible.value.map((known) => known.id)
  const at = order.indexOf(connection.id)
  const next = order[at + 1] ?? order[at - 1] ?? null
  deleting.value = null
  const removed = await run(() => store.remove(connection), `Deleted ${connection.title}`)
  if (removed === null) return
  await select(next)
  await focusNode(next)
}
</script>

<template>
  <div class="pane-page">
    <p class="sr-only" role="status" aria-live="polite" data-testid="connections-live">{{ announcement }}</p>

    <RouterLink
      v-if="returnTo && backLabel"
      :to="returnTo"
      class="focus-ring -mb-2 inline-flex w-fit items-center gap-1.5 rounded-key text-small text-text-muted hover:text-text"
      data-testid="back-link"
    >
      <span aria-hidden="true">←</span> Back to {{ backLabel }}
    </RouterLink>

    <Transition name="route-pane" @leave="(_element, done) => done()">
      <ConnectionDetail
        v-if="selected"
        ref="detailPane"
        :key="selected.id"
        :connection="selected"
        @edit="sheet.edit(selected)"
        @delete="askDelete"
        @edit-companies="sheet.editCompanies(selected.id)"
      />

      <AppEmptyState
        v-else-if="notFound"
        title="This connection no longer exists"
        description="It was deleted, possibly from another window."
        data-testid="connection-not-found"
      >
        <AppButton size="sm" variant="secondary" @click="select(null)">Back to connections</AppButton>
      </AppEmptyState>

      <div v-else class="flex flex-col gap-5">
        <PaneHeadline title="Connections">
          Accounts and servers shared across projects
          <template #actions>
            <AppButton variant="primary" data-testid="new-connection" @click="sheet.create(null, newConnectionCompanies)">
              + New connection
            </AppButton>
          </template>
        </PaneHeadline>

        <PaneBlock>
          <template #header>
            <ConnectionFilterBar
              :filter="filter"
              :companies="companies"
              :hide-clear="!visible.length"
              @change="setFilter"
              @clear="clearFilters"
            />
            <p class="ml-auto text-small tabular-nums text-text-subtle" data-testid="connections-count">
              {{ visible.length }} of {{ store.connections.length }}
            </p>
          </template>

          <div
            v-if="showSkeleton"
            class="flex flex-col gap-2 p-3"
            role="status"
            aria-busy="true"
            aria-label="Loading connections"
            data-testid="connections-loading"
          >
            <span class="sr-only">Loading connections…</span>
            <div v-for="row in 5" :key="row" class="skeleton h-9 rounded-control" aria-hidden="true" />
          </div>

          <AppEmptyState
            v-else-if="loadFailed && !store.loaded"
            class="m-4"
            title="Connections did not load"
            description="The list could not be read. Check that Rekall is running, then try again."
            data-testid="connections-error"
          >
            <AppButton size="sm" variant="secondary" data-testid="retry-load" @click="load">Retry</AppButton>
          </AppEmptyState>

          <ConnectionEmptyState
            v-else-if="!visible.length"
            class="m-4"
            :filtered="filtered && store.connections.length > 0"
            :filter-summary="filterSummary"
            :company-name="filteredCompanyName"
            @start="sheet.create($event, newConnectionCompanies)"
            @create="sheet.create(null, newConnectionCompanies)"
            @clear="clearFilters"
          />

          <ConnectionsTable v-else :connections="visible" :companies="companies" />
        </PaneBlock>
      </div>
    </Transition>

    <Transition name="dialog">
      <ConnectionDeleteDialog v-if="deleting" :connection="deleting" :detail="store.detailOf(deleting.id)" @cancel="keepConnection" @confirm="confirmDelete" />
    </Transition>
  </div>
</template>
