<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import CompanyMark from '@/components/ui/CompanyMark.vue'
import { scopeOf } from '@/features/connection/lib/connection-scope'
import { credentialNoun } from '@/features/connection/lib/credential-draft'
import type { Connection, ConnectionCompanyMark } from '@/features/connection/model/connection'

const props = defineProps<{
  connection: Connection
  companies: readonly ConnectionCompanyMark[]
  checkFailed: boolean
  open: boolean
  to: RouteLocationRaw
}>()

const MARKS_SHOWN = 3

const sharedCompanies = computed(() => props.companies.filter((company) => props.connection.companyIds.includes(company.id)))
const names = computed(() => sharedCompanies.value.map((company) => company.name).join(', '))
const hidden = computed(() => sharedCompanies.value.length - MARKS_SHOWN)
</script>

<template>
  <RouterLink
    :to="to"
    class="focus-ring-inset flex min-h-13 items-center gap-2.5 rounded-control border px-2.5 py-1.5 transition-colors duration-(--motion-quick)"
    :class="open ? 'border-border-strong bg-surface-raised' : 'border-transparent hover:bg-surface-raised'"
    :aria-current="open ? 'true' : undefined"
    :data-connection-id="connection.id"
    data-testid="connection-row"
  >
    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="truncate text-body font-medium text-text" :title="connection.title" data-testid="connection-name">{{ connection.title }}</span>
      <span v-if="!connection.credentialSetAt" class="text-caption font-medium text-warn" data-testid="connection-missing">
        No {{ credentialNoun(connection.kind) }}
      </span>
      <span v-else-if="checkFailed" class="text-caption font-medium text-danger" data-testid="connection-failed">Check failed</span>
      <span v-else class="truncate font-mono text-caption text-text-subtle" :title="scopeOf(connection)" data-testid="connection-scope">
        {{ scopeOf(connection) }}
      </span>
    </span>
    <span v-if="connection.companyIds.length" class="flex shrink-0 items-center gap-[3px]" :title="names" data-testid="connection-companies">
      <span class="sr-only">Shared with {{ names }}</span>
      <CompanyMark
        v-for="company in sharedCompanies.slice(0, MARKS_SHOWN)"
        :key="company.id"
        :company-id="company.id"
        :name="company.name"
        :image-version="company.logoImageVersion"
        :size="18"
      />
      <span v-if="hidden > 0" class="text-caption tabular-nums text-text-subtle" aria-hidden="true">+{{ hidden }}</span>
    </span>
    <span v-else class="shrink-0 text-caption font-medium text-warn" data-testid="connection-unshared">Not shared</span>
  </RouterLink>
</template>
