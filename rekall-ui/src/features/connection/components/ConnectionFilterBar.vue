<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppSelect, { type SelectOption } from '@/components/ui/AppSelect.vue'
import { CONNECTION_STATUSES, CONNECTION_STATUS_LABEL, activeFilterCount } from '@/features/connection/lib/connection-filter'
import type { ConnectionFilter } from '@/features/connection/lib/connection-filter'
import { KIND_ORDER } from '@/features/connection/lib/connection-order'
import { CONNECTION_KIND_LABEL } from '@/features/connection/model/connection'
import { asCompanyId, type CompanyId } from '@/model/branded'

/** The table's three filters: a company ("shared with"), a kind and a status. They narrow the table and never reorder it. */
const props = defineProps<{
  filter: ConnectionFilter
  companies: readonly { readonly id: CompanyId; readonly name: string }[]
  hideClear?: boolean
}>()
const emit = defineEmits<{ change: [filter: ConnectionFilter]; clear: [] }>()

const count = computed(() => activeFilterCount(props.filter))
const companyOptions = computed<SelectOption[]>(() => props.companies.map((company) => ({ value: company.id, label: company.name })))
const kindOptions: SelectOption[] = KIND_ORDER.map((kind) => ({ value: kind, label: CONNECTION_KIND_LABEL[kind] }))
const statusOptions: SelectOption[] = CONNECTION_STATUSES.map((status) => ({ value: status, label: CONNECTION_STATUS_LABEL[status] }))

function changeCompany(value: string): void {
  emit('change', { ...props.filter, companyId: value ? asCompanyId(value) : null })
}

function changeKind(value: string): void {
  emit('change', { ...props.filter, kind: KIND_ORDER.find((kind) => kind === value) ?? null })
}

function changeStatus(value: string): void {
  emit('change', { ...props.filter, status: CONNECTION_STATUSES.find((status) => status === value) ?? null })
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2.5" role="search" aria-label="Filter connections">
    <AppSelect
      class="w-48"
      aria-label="Shared with company"
      :model-value="filter.companyId"
      :options="companyOptions"
      placeholder="Any company"
      data-testid="filter-company"
      @update:model-value="changeCompany"
    />
    <AppSelect
      class="w-40"
      aria-label="Kind"
      :model-value="filter.kind"
      :options="kindOptions"
      placeholder="Any kind"
      data-testid="filter-kind"
      @update:model-value="changeKind"
    />
    <AppSelect
      class="w-56"
      aria-label="Status"
      :model-value="filter.status"
      :options="statusOptions"
      placeholder="Any status"
      data-testid="filter-status"
      @update:model-value="changeStatus"
    />
    <AppButton v-if="count && !hideClear" size="sm" variant="ghost" data-testid="clear-filters" @click="emit('clear')">
      Clear filters
    </AppButton>
  </div>
</template>
