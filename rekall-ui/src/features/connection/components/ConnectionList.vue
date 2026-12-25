<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import AppSelect from '@/components/ui/AppSelect.vue'
import ConnectionListRow from '@/features/connection/components/ConnectionListRow.vue'
import { CONNECTION_KIND_LABEL } from '@/features/connection/model/connection'
import type { Connection, ConnectionCompanyMark, ConnectionKind } from '@/features/connection/model/connection'
import type { CompanyId, ConnectionId } from '@/model/branded'

const props = defineProps<{
  kind: ConnectionKind
  connections: readonly Connection[]
  companies: readonly ConnectionCompanyMark[]
  companyId: CompanyId | null
  openId: ConnectionId | null
  failed: ReadonlySet<ConnectionId>
  linkTo: (id: ConnectionId) => RouteLocationRaw
}>()
const emit = defineEmits<{ company: [id: CompanyId | null] }>()

const companyOptions = computed(() => props.companies.map((company) => ({ value: company.id as string, label: company.name })))

function chooseCompany(value: string): void {
  emit('company', props.companies.find((company) => company.id === value)?.id ?? null)
}

function moveFocus(event: KeyboardEvent): void {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  const rows = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-connection-id]'))
  const at = rows.indexOf(document.activeElement as HTMLElement)
  const next = at === -1 ? undefined : rows[at + (event.key === 'ArrowDown' ? 1 : -1)]
  if (!next) return
  event.preventDefault()
  next.focus()
}
</script>

<template>
  <nav
    class="flex min-w-0 flex-col gap-0.5 border-r border-border px-2 py-3 @max-[820px]:border-b @max-[820px]:border-r-0"
    :aria-label="`${CONNECTION_KIND_LABEL[kind]} connections`"
    data-testid="connection-list"
    @keydown="moveFocus"
  >
    <AppSelect
      class="mb-2"
      :model-value="companyId"
      :options="companyOptions"
      placeholder="Any company"
      aria-label="Shared with"
      data-testid="company-filter"
      @update:model-value="chooseCompany"
    />
    <ConnectionListRow
      v-for="connection in connections"
      :key="connection.id"
      :connection="connection"
      :companies="companies"
      :check-failed="failed.has(connection.id)"
      :open="connection.id === openId"
      :to="linkTo(connection.id)"
    />
  </nav>
</template>
