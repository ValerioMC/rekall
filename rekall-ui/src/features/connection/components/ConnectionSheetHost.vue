<script setup lang="ts">
import { computed, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ConnectionCompaniesDialog from '@/features/connection/components/ConnectionCompaniesDialog.vue'
import ConnectionSheet from '@/features/connection/components/ConnectionSheet.vue'
import { useFocusReturn } from '@/features/connection/composables/useFocusReturn'
import { useConnectionSheetStore } from '@/features/connection/store/connectionSheet.store'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useConsoleStore } from '@/stores/console.store'
import type { Connection } from '@/features/connection/model/connection'

/** Draws the connection sheet and the companies dialog the sheet store asks for, and opens what was saved. */
const sheet = useConnectionSheetStore()
const connections = useConnectionsStore()
const consoleStore = useConsoleStore()
const route = useRoute()
const router = useRouter()
const sheetFocus = useFocusReturn()
const dialogFocus = useFocusReturn()

const companies = computed(() =>
  consoleStore.companies.map((company) => ({ id: company.id, name: company.name, logoImageVersion: company.logoImageVersion ?? null }))
)
const sharedDetail = computed(() => (sheet.companiesOf ? connections.detailOf(sheet.companiesOf) : null))

watch(
  () => sheet.request !== null,
  (open) => (open ? sheetFocus.remember() : sheetFocus.restore())
)
watch(
  () => sheet.companiesOf,
  (id) => {
    if (!id) return dialogFocus.restore()
    dialogFocus.remember()
    if (!connections.detailOf(id)) void connections.loadDetail(id)
  }
)

onUnmounted(() => {
  sheet.close()
  sheet.closeCompanies()
})

async function open(saved: Connection): Promise<void> {
  const query = route.name === 'connections' ? route.query : {}
  await router.push({ name: 'connections', params: { id: saved.id }, query })
  if (!saved.credentialSetAt) sheet.askForCredential(saved.id)
}
</script>

<template>
  <Teleport to="body">
    <Transition name="slide-over">
      <ConnectionSheet
        v-if="sheet.request"
        :connection="sheet.request.connection"
        :initial-kind="sheet.request.kind"
        :initial-company-ids="sheet.request.companyIds"
        :companies="companies"
        @close="sheet.close()"
        @saved="open"
        @edit-companies="sheet.request.connection && sheet.editCompanies(sheet.request.connection.id)"
      />
    </Transition>

    <Transition name="dialog">
      <ConnectionCompaniesDialog v-if="sharedDetail" :detail="sharedDetail" :companies="companies" @close="sheet.closeCompanies()" />
    </Transition>
  </Teleport>
</template>
