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
import ConnectionList from '@/features/connection/components/ConnectionList.vue'
import ConnectionSystemBar from '@/features/connection/components/ConnectionSystemBar.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConnectionStream } from '@/features/connection/composables/useConnectionStream'
import { useConnectionsRoute } from '@/features/connection/composables/useConnectionsRoute'
import { useFocusReturn } from '@/features/connection/composables/useFocusReturn'
import { changeAnnouncement } from '@/features/connection/lib/connection-changes'
import { sharedWith } from '@/features/connection/lib/connection-filter'
import { invitationOf, needsOf } from '@/features/connection/lib/connection-needs'
import { firstKindOf } from '@/features/connection/lib/connection-order'
import { returnLabelOf } from '@/features/connection/lib/connection-route'
import { hubSystems } from '@/features/connection/lib/connection-systems'
import { CONNECTION_KIND_LABEL, CONNECTION_KIND_NOUN } from '@/features/connection/model/connection'
import { useConnectionSheetStore } from '@/features/connection/store/connectionSheet.store'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useConsoleStore } from '@/stores/console.store'
import type { Connection, ConnectionKind } from '@/features/connection/model/connection'
import type { CompanyId, ConnectionId } from '@/model/branded'

/**
 * The pane where every connection is configured once. One system is open at a time, and in it one
 * connection beside the list of its kind. The URL names the open connection and the company the
 * list is narrowed to.
 */
const PANEL_ID = 'connections-system'

const store = useConnectionsStore()
const consoleStore = useConsoleStore()
const sheet = useConnectionSheetStore()
const { run } = useAsyncAction()
const { selectedId, view, returnTo, isOnHub, linkTo, open, settle } = useConnectionsRoute()
const dialogFocus = useFocusReturn()

const loadFailed = ref(false)
const announcement = ref('')
const deleting = ref<Connection | null>(null)
const detailPane = ref<InstanceType<typeof ConnectionDetail> | null>(null)

const companyId = computed(() => view.value.companyId)
const selected = computed(() => (selectedId.value ? store.connectionById(selectedId.value) : null))
const notFound = computed(() => store.loaded && selectedId.value !== null && selected.value === null)
const showSkeleton = computed(() => !store.loaded && !loadFailed.value)

const openKind = computed<ConnectionKind>(
  () =>
    selected.value?.kind ??
    view.value.kind ??
    firstKindOf(sharedWith(store.connections, companyId.value)) ??
    firstKindOf(store.connections) ??
    'KUBERNETES'
)
const ofKind = computed(() => store.connections.filter((connection) => connection.kind === openKind.value))
const listed = computed(() => {
  const shared = sharedWith(ofKind.value, companyId.value)
  return ofKind.value.filter((connection) => shared.includes(connection) || connection.id === selectedId.value)
})
const shown = computed(() => (notFound.value ? null : (selected.value ?? listed.value[0] ?? null)))

const failed = computed<ReadonlySet<ConnectionId>>(
  () => new Set(store.connections.filter((connection) => store.checkOf(connection.id)?.ok === false).map((connection) => connection.id))
)
const systems = computed(() => hubSystems(store.connections, failed.value, companyId.value))
const companies = computed(() =>
  consoleStore.companies.map((company) => ({ id: company.id, name: company.name, logoImageVersion: company.logoImageVersion ?? null }))
)
const companyName = computed(() => companies.value.find((company) => company.id === companyId.value)?.name ?? 'this company')
const backLabel = computed(() =>
  returnTo.value
    ? returnLabelOf(returnTo.value, new Map(consoleStore.projects.map((project) => [project.id as string, project.title])))
    : null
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
  () => (store.loaded && isOnHub.value && !selectedId.value ? (shown.value?.id ?? null) : null),
  (id) => {
    if (id) void settle({ id, kind: null, companyId: companyId.value })
  },
  { immediate: true }
)

watch(
  [() => sheet.credentialWanted, shown, detailPane],
  async ([wanted, connection, pane]) => {
    if (!wanted || connection?.id !== wanted || !pane) return
    await nextTick()
    pane.focusCredential()
    sheet.credentialAsked()
  },
  { flush: 'post' }
)

function openSystem(kind: ConnectionKind): void {
  if (kind === openKind.value) return
  const [first] = sharedWith(store.connections, companyId.value).filter((connection) => connection.kind === kind)
  void open(first?.id ?? null, kind)
}

function narrowTo(company: CompanyId | null): void {
  const kept = shown.value && (company === null || shown.value.companyIds.includes(company)) ? shown.value.id : null
  void settle({ id: kept, kind: openKind.value, companyId: company })
}

function createHere(): void {
  sheet.create(openKind.value, companyId.value ? [companyId.value] : [])
}

function askDelete(): void {
  dialogFocus.remember()
  deleting.value = shown.value
}

function keepConnection(): void {
  deleting.value = null
  dialogFocus.restore()
}

async function focusRow(id: ConnectionId | null): Promise<void> {
  await nextTick()
  const row = id ? document.querySelector<HTMLElement>(`[data-testid="connection-list"] [data-connection-id="${id}"]`) : null
  row?.focus()
}

async function confirmDelete(): Promise<void> {
  const connection = deleting.value
  if (!connection) return
  const order = listed.value.map((known) => known.id)
  const at = order.indexOf(connection.id)
  const next = order[at + 1] ?? order[at - 1] ?? null
  deleting.value = null
  const removed = await run(() => store.remove(connection), `Deleted ${connection.title}`)
  if (removed === null) return
  await open(next, connection.kind)
  await focusRow(next)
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

    <PaneHeadline title="Connections">
      Accounts and servers shared across projects
      <template #actions>
        <AppButton :variant="shown && !shown.credentialSetAt ? 'secondary' : 'primary'" data-testid="new-connection" @click="createHere">
          + New {{ CONNECTION_KIND_NOUN[openKind] }}
        </AppButton>
      </template>
    </PaneHeadline>

    <PaneBlock>
      <div
        v-if="showSkeleton"
        class="flex flex-col gap-2 p-3"
        role="status"
        aria-busy="true"
        aria-label="Loading connections"
        data-testid="connections-loading"
      >
        <span class="sr-only">Loading connections…</span>
        <div class="skeleton h-11 rounded-control" aria-hidden="true" />
        <div v-for="row in 4" :key="row" class="skeleton h-12 w-64 rounded-control" aria-hidden="true" />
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

      <template v-else>
        <ConnectionSystemBar :systems="systems" :model-value="openKind" :panel-id="PANEL_ID" @update:model-value="openSystem" />

        <div :id="PANEL_ID" role="tabpanel" :aria-label="CONNECTION_KIND_LABEL[openKind]">
          <ConnectionEmptyState
            v-if="!ofKind.length && !notFound"
            :kind="openKind"
            :title="`No ${CONNECTION_KIND_NOUN[openKind]} yet`"
            :text="invitationOf(openKind)"
            :needs="needsOf(openKind)"
            data-testid="connections-empty"
          />

          <div v-else class="grid min-h-[520px] grid-cols-[272px_minmax(0,1fr)] @max-[820px]:min-h-0 @max-[820px]:grid-cols-1">
            <ConnectionList
              :kind="openKind"
              :connections="listed"
              :companies="companies"
              :company-id="companyId"
              :open-id="shown?.id ?? null"
              :failed="failed"
              :link-to="linkTo"
              @company="narrowTo"
            />

            <Transition name="route-pane" @leave="(_element, done) => done()">
              <ConnectionDetail
                v-if="shown"
                ref="detailPane"
                :key="shown.id"
                :connection="shown"
                @edit="sheet.edit(shown)"
                @delete="askDelete"
                @edit-companies="sheet.editCompanies(shown.id)"
              />

              <AppEmptyState
                v-else-if="notFound"
                class="m-5 self-start"
                title="This connection no longer exists"
                description="It was deleted, possibly from another window."
                data-testid="connection-not-found"
              >
                <AppButton size="sm" variant="secondary" @click="open(null)">Back to connections</AppButton>
              </AppEmptyState>

              <ConnectionEmptyState
                v-else
                :kind="openKind"
                :title="`No ${CONNECTION_KIND_NOUN[openKind]} is shared with ${companyName}`"
                :text="`Add one for ${companyName}, or open one of the others and share it.`"
                data-testid="connections-empty-filtered"
              >
                <AppButton variant="secondary" data-testid="empty-clear-company" @click="narrowTo(null)">Show any company</AppButton>
              </ConnectionEmptyState>
            </Transition>
          </div>
        </div>
      </template>
    </PaneBlock>

    <Transition name="dialog">
      <ConnectionDeleteDialog v-if="deleting" :connection="deleting" :detail="store.detailOf(deleting.id)" @cancel="keepConnection" @confirm="confirmDelete" />
    </Transition>
  </div>
</template>
