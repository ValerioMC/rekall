<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import CompanyMark from '@/components/ui/CompanyMark.vue'
import ConnectionCredentialState from '@/features/connection/components/ConnectionCredentialState.vue'
import { scopeOf } from '@/features/connection/lib/connection-scope'
import { CONNECTION_COLUMNS } from '@/features/connection/lib/connection-table-columns'
import { CONNECTION_KIND_LABEL, type Connection, type ConnectionCompanyMark } from '@/features/connection/model/connection'

/** One connection of a band. The row opens its pane; the kind is the band's, so the row carries none. */
const props = defineProps<{
  connection: Connection
  sharedWith: readonly ConnectionCompanyMark[]
  checkFailed: boolean
}>()

const MARKS_SHOWN = 3
const route = useRoute()

const companyNames = computed(() => props.sharedWith.map((company) => company.name).join(', '))
const marksShown = computed(() => props.sharedWith.slice(0, MARKS_SHOWN))
const credentialWords = computed(() => {
  if (props.connection.credentialSetAt === null) return 'no credential'
  return props.checkFailed ? 'credential check failed' : 'credential stored'
})
const rowAriaLabel = computed(
  () =>
    `Open ${props.connection.title}, ${CONNECTION_KIND_LABEL[props.connection.kind]}, ${credentialWords.value}, ` +
    (props.sharedWith.length ? `shared with ${companyNames.value}` : 'not shared with any company')
)
</script>

<template>
  <div
    role="row"
    class="group/row relative min-h-(--spacing-row) border-b border-border bg-surface py-1 transition-colors duration-(--motion-quick) last:border-b-0 focus-within:bg-surface-raised hover:bg-surface-raised"
    :class="CONNECTION_COLUMNS"
    data-testid="connection-row"
  >
    <span role="cell" class="flex min-w-0 flex-col">
      <RouterLink
        :to="{ name: 'connections', params: { id: connection.id }, query: route.query }"
        class="focus-ring-inset absolute inset-0"
        :aria-label="rowAriaLabel"
        data-testid="connection-link"
      />
      <span class="pointer-events-none truncate font-medium text-text" :title="connection.title" data-testid="connection-name">{{ connection.title }}</span>
      <span
        class="pointer-events-none hidden min-w-0 truncate text-caption @max-[820px]:block"
        :class="sharedWith.length ? 'text-text-subtle' : 'text-warn'"
        :title="companyNames"
        data-testid="connection-sharing-caption"
      >
        {{ sharedWith.length ? companyNames : 'Not shared with any company' }}
      </span>
    </span>
    <span role="cell" class="pointer-events-none min-w-0 truncate font-mono text-caption text-text-subtle" data-testid="connection-scope">
      {{ scopeOf(connection) }}
    </span>
    <span role="cell" class="pointer-events-none">
      <ConnectionCredentialState :credential-set-at="connection.credentialSetAt" :check-failed="checkFailed" quiet />
    </span>
    <span role="cell" class="pointer-events-none flex min-w-0 items-center gap-2 @max-[820px]:hidden">
      <template v-if="sharedWith.length">
        <span class="flex shrink-0 items-center -space-x-1" aria-hidden="true">
          <CompanyMark
            v-for="company in marksShown"
            :key="company.id"
            class="ring-2 ring-surface group-hover/row:ring-surface-raised group-focus-within/row:ring-surface-raised"
            :company-id="company.id"
            :name="company.name"
            :image-version="company.logoImageVersion"
            :size="18"
          />
        </span>
        <span class="min-w-0 truncate text-text-muted" :title="companyNames" data-testid="connection-companies">{{ companyNames }}</span>
      </template>
      <span v-else class="inline-flex items-center gap-1.5 text-caption font-medium text-warn" data-testid="connection-unshared">
        <svg viewBox="0 0 16 16" class="size-3.5 shrink-0" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.4 2" />
        </svg>
        Not shared
      </span>
    </span>
    <span role="cell" class="pointer-events-none justify-self-end tabular-nums @max-[820px]:hidden" :class="connection.projectCount ? 'text-text-muted' : 'text-text-subtle'">
      {{ connection.projectCount || '–' }}
    </span>
  </div>
</template>
