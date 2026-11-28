<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import ConnectionCredentialState from '@/features/connection/components/ConnectionCredentialState.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { projectsOf } from '@/features/connection/lib/connection-impact'
import { scopeOf } from '@/features/connection/lib/connection-scope'
import { sortedByKind } from '@/features/connection/lib/connection-order'
import { CONNECTION_KIND_LABEL, type Connection } from '@/features/connection/model/connection'
import { useConnectionSheetStore } from '@/features/connection/store/connectionSheet.store'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import type { Company } from '@/features/catalog/model/catalog'

/** The connections shared with a company, each with its credential and the projects that use it. */
const props = defineProps<{ company: Company }>()

const store = useConnectionsStore()
const sheet = useConnectionSheetStore()
const { run } = useAsyncAction()

const COLUMNS =
  'ledger-columns [--ledger-template:96px_minmax(120px,1fr)_minmax(160px,1.4fr)_110px_minmax(120px,1.2fr)] @max-[820px]:[--ledger-template:80px_minmax(110px,1fr)_minmax(130px,1.2fr)_110px]'

const shared = computed(() => sortedByKind(store.connectionsOf(props.company.id)))

/** Changes when a connection is shared, bound or edited, which is when who uses it has to be read again. */
const revision = computed(() => shared.value.map((one) => `${one.id}:${one.projectCount}:${one.updatedAt}`).join(' '))

watch(
  revision,
  () => void run(() => Promise.all(shared.value.map((one) => store.loadDetail(one.id)))),
  { immediate: true }
)

function usedBy(connection: Connection): string {
  const detail = store.detailOf(connection.id)
  if (!detail) return '…'
  return projectsOf(detail.projects).map((project) => project.title).join(', ') || 'No project'
}
</script>

<template>
  <PaneBlock title="Shared connections">
    <template #header>
      <AppButton size="sm" data-testid="share-connection" @click="sheet.create(null, [company.id])">Share a connection</AppButton>
    </template>

    <template v-if="shared.length">
      <div class="min-h-8 border-b border-border text-caption text-text-subtle" :class="COLUMNS">
        <span>Kind</span><span>Name</span><span>Address</span><span>Credential</span><span class="@max-[820px]:hidden">Used by</span>
      </div>
      <RouterLink
        v-for="connection in shared"
        :key="connection.id"
        :to="{ name: 'connections', params: { id: connection.id } }"
        class="focus-ring min-h-(--spacing-row) border-b border-border -outline-offset-2 transition-colors last:border-b-0 hover:bg-surface-raised"
        :class="COLUMNS"
        data-testid="company-connection"
      >
        <span class="text-text-muted">{{ CONNECTION_KIND_LABEL[connection.kind] }}</span>
        <span class="truncate font-medium text-text">{{ connection.title }}</span>
        <span class="truncate font-mono text-caption text-text-subtle">{{ scopeOf(connection) }}</span>
        <ConnectionCredentialState :credential-set-at="connection.credentialSetAt" :check-failed="store.checkOf(connection.id)?.ok === false" />
        <span class="truncate text-text-muted @max-[820px]:hidden">{{ usedBy(connection) }}</span>
      </RouterLink>
    </template>
    <p v-else class="px-5 py-9 text-center text-text-subtle" data-testid="company-connections-none">
      No connection is shared with this company.
    </p>
  </PaneBlock>
</template>
