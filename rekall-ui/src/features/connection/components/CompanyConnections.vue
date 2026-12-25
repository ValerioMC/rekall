<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import ConnectionCredentialState from '@/features/connection/components/ConnectionCredentialState.vue'
import ConnectionKindIcon from '@/features/connection/components/ConnectionKindIcon.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { projectsOf } from '@/features/connection/lib/connection-impact'
import { scopeOf } from '@/features/connection/lib/connection-scope'
import { sectionsByKind } from '@/features/connection/lib/connection-filter'
import { credentialNoun } from '@/features/connection/lib/credential-draft'
import { CONNECTION_KIND_LABEL, type Connection } from '@/features/connection/model/connection'
import { useConnectionSheetStore } from '@/features/connection/store/connectionSheet.store'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import type { Company } from '@/features/catalog/model/catalog'

/** The connections shared with a company, under the system each belongs to, with its credential and the projects that use it. */
const props = defineProps<{ company: Company }>()

const store = useConnectionsStore()
const sheet = useConnectionSheetStore()
const { run } = useAsyncAction()

const GROUP = 'grid grid-cols-[148px_minmax(0,1fr)] @max-[820px]:grid-cols-[124px_minmax(0,1fr)]'
const ROW =
  'grid grid-cols-[minmax(110px,1fr)_minmax(140px,1.4fr)_124px_minmax(90px,0.8fr)] items-center gap-x-3.5 px-2.5 @max-[820px]:grid-cols-[minmax(110px,1fr)_minmax(120px,1.2fr)_116px]'

const shared = computed(() => store.connectionsOf(props.company.id))
const groups = computed(() => sectionsByKind(shared.value))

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

    <template v-if="groups.length">
      <div class="bg-canvas text-caption text-text-subtle" :class="GROUP" aria-hidden="true">
        <span class="flex h-8 items-center pl-3">System</span>
        <div class="min-h-8" :class="ROW">
          <span>Name</span><span>Address</span><span>Credential</span><span class="@max-[820px]:hidden">Used by</span>
        </div>
      </div>
      <section
        v-for="group in groups"
        :key="group.kind"
        class="border-t border-border-strong"
        :class="GROUP"
        :aria-label="CONNECTION_KIND_LABEL[group.kind]"
        :data-testid="`company-system-${group.kind}`"
      >
        <h3 class="flex h-(--spacing-row) items-center gap-2.5 pl-3 text-body font-semibold text-text">
          <ConnectionKindIcon :kind="group.kind" :size="18" decorative />
          <span class="truncate">{{ CONNECTION_KIND_LABEL[group.kind] }}</span>
        </h3>
        <div class="min-w-0">
          <RouterLink
            v-for="connection in group.connections"
            :key="connection.id"
            :to="{ name: 'connections', params: { id: connection.id } }"
            class="focus-ring-inset min-h-(--spacing-row) transition-colors duration-(--motion-quick) not-first:border-t not-first:border-border hover:bg-surface-raised"
            :class="ROW"
            data-testid="company-connection"
          >
            <span class="truncate font-medium text-text">{{ connection.title }}</span>
            <span class="truncate font-mono text-caption text-text-subtle">{{ scopeOf(connection) }}</span>
            <ConnectionCredentialState
              :credential-set-at="connection.credentialSetAt"
              :noun="credentialNoun(connection.kind)"
              :check-failed="store.checkOf(connection.id)?.ok === false"
              :quiet="connection.credentialSetAt !== null"
            />
            <span class="truncate text-text-muted @max-[820px]:hidden">{{ usedBy(connection) }}</span>
          </RouterLink>
        </div>
      </section>
    </template>
    <p v-else class="px-5 py-9 text-center text-text-subtle" data-testid="company-connections-none">
      No connection is shared with this company.
    </p>
  </PaneBlock>
</template>
