<script setup lang="ts">
import { computed, ref } from 'vue'
import ConnectionsBandHeader from '@/features/connection/components/ConnectionsBandHeader.vue'
import ConnectionsTableRow from '@/features/connection/components/ConnectionsTableRow.vue'
import { bandsByKind } from '@/features/connection/lib/connection-bands'
import { CONNECTION_COLUMNS } from '@/features/connection/lib/connection-table-columns'
import { CONNECTION_KIND_LABEL, type Connection, type ConnectionCompanyMark, type ConnectionKind } from '@/features/connection/model/connection'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import type { ConnectionId } from '@/model/branded'

/** Connections as a table in one band per kind, each band foldable, each row a link to its pane. */
const props = defineProps<{
  connections: readonly Connection[]
  companies: readonly ConnectionCompanyMark[]
}>()

const store = useConnectionsStore()
const collapsed = ref<ReadonlySet<ConnectionKind>>(new Set())

const companyById = computed(() => new Map(props.companies.map((company) => [company.id, company])))
const failedChecks = computed<ReadonlySet<ConnectionId>>(
  () => new Set(props.connections.filter((connection) => store.checkOf(connection.id)?.ok === false).map((connection) => connection.id))
)
const bands = computed(() => bandsByKind(props.connections, failedChecks.value))

function sharedWith(connection: Connection): ConnectionCompanyMark[] {
  return connection.companyIds.flatMap((id) => companyById.value.get(id) ?? [])
}

function isOpen(kind: ConnectionKind): boolean {
  return !collapsed.value.has(kind)
}

function toggleBand(kind: ConnectionKind): void {
  const next = new Set(collapsed.value)
  if (next.has(kind)) next.delete(kind)
  else next.add(kind)
  collapsed.value = next
}
</script>

<template>
  <div class="overflow-x-auto">
    <div role="table" aria-label="Connections" data-testid="connections-table">
      <div role="rowgroup">
        <div role="row" class="min-h-8 border-b border-border bg-canvas text-caption text-text-subtle" :class="CONNECTION_COLUMNS">
          <span role="columnheader">Name</span>
          <span role="columnheader">Address</span>
          <span role="columnheader">Credential</span>
          <span role="columnheader" class="@max-[820px]:hidden">Shared with</span>
          <span role="columnheader" class="justify-self-end @max-[820px]:hidden">Projects</span>
        </div>
      </div>

      <TransitionGroup tag="div" role="presentation" name="connection-list" data-testid="connection-bands">
        <div
          v-for="band in bands"
          :key="band.kind"
          role="rowgroup"
          :aria-label="CONNECTION_KIND_LABEL[band.kind]"
          class="border-t border-border-strong first:border-t-0"
          :data-testid="`connection-band-${band.kind}`"
        >
          <ConnectionsBandHeader :band="band" :open="isOpen(band.kind)" @toggle="toggleBand(band.kind)" />
          <Transition name="connection-band">
            <TransitionGroup v-if="isOpen(band.kind)" tag="div" role="presentation" name="connection-list" data-testid="connection-band-rows">
              <ConnectionsTableRow
                v-for="connection in band.connections"
                :key="connection.id"
                :connection="connection"
                :shared-with="sharedWith(connection)"
                :check-failed="failedChecks.has(connection.id)"
              />
            </TransitionGroup>
          </Transition>
        </div>
      </TransitionGroup>
    </div>
  </div>
</template>
