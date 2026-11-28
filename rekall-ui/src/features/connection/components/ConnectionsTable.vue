<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import ConnectionCredentialState from '@/features/connection/components/ConnectionCredentialState.vue'
import ConnectionKindIcon from '@/features/connection/components/ConnectionKindIcon.vue'
import { scopeOf } from '@/features/connection/lib/connection-scope'
import { CONNECTION_KIND_LABEL, type Connection } from '@/features/connection/model/connection'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import type { CompanyId } from '@/model/branded'

/** Connections as a table, each row a link to its pane. */
const props = defineProps<{
  connections: readonly Connection[]
  companies: readonly { readonly id: CompanyId; readonly name: string }[]
}>()

const route = useRoute()
const store = useConnectionsStore()

const COLUMNS =
  'ledger-columns [--ledger-template:120px_minmax(130px,1fr)_minmax(180px,1.5fr)_110px_minmax(120px,1fr)_64px] @max-[820px]:[--ledger-template:104px_minmax(110px,1fr)_minmax(130px,1.3fr)_110px]'

function sharedWith(connection: Connection): string {
  return props.companies
    .filter((company) => connection.companyIds.includes(company.id))
    .map((company) => company.name)
    .join(', ')
}
</script>

<template>
  <div class="min-h-8 border-b border-border text-caption text-text-subtle" :class="COLUMNS">
    <span>Kind</span><span>Name</span><span>Address</span><span>Credential</span>
    <span class="@max-[820px]:hidden">Companies</span><span class="justify-self-end @max-[820px]:hidden">Projects</span>
  </div>
  <RouterLink
    v-for="connection in connections"
    :key="connection.id"
    :to="{ name: 'connections', params: { id: connection.id }, query: route.query }"
    class="focus-ring min-h-(--spacing-row) border-b border-border -outline-offset-2 transition-colors last:border-b-0 hover:bg-surface-raised"
    :class="COLUMNS"
    data-testid="connection-row"
  >
    <span class="flex items-center gap-2 text-text-muted">
      <ConnectionKindIcon :kind="connection.kind" :size="14" />
      {{ CONNECTION_KIND_LABEL[connection.kind] }}
    </span>
    <span class="truncate font-medium text-text" data-testid="connection-name">{{ connection.title }}</span>
    <span class="truncate font-mono text-caption text-text-subtle" data-testid="connection-scope">{{ scopeOf(connection) }}</span>
    <ConnectionCredentialState :credential-set-at="connection.credentialSetAt" :check-failed="store.checkOf(connection.id)?.ok === false" />
    <span v-if="connection.companyIds.length" class="truncate text-text-muted @max-[820px]:hidden">{{ sharedWith(connection) }}</span>
    <span v-else class="truncate text-warn @max-[820px]:hidden" data-testid="connection-unshared">Not shared with any company</span>
    <span class="justify-self-end tabular-nums text-text-muted @max-[820px]:hidden">{{ connection.projectCount || '–' }}</span>
  </RouterLink>
</template>
