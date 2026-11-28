<script setup lang="ts">
import { ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import RecordDialog from '@/features/catalog/components/RecordDialog.vue'
import { companyDraft, type RecordDraft } from '@/features/catalog/model/record-draft'
import { useConnectionSheetStore } from '@/features/connection/store/connectionSheet.store'

/** The two records the tree itself can start: a company and a connection. */
const sheet = useConnectionSheetStore()
const editing = ref<RecordDraft | null>(null)
</script>

<template>
  <AppButton variant="ghost" size="sm" data-testid="tree-new-company" @click="editing = companyDraft()">+ Company</AppButton>
  <AppButton variant="ghost" size="sm" data-testid="tree-new-connection" @click="sheet.create()">+ Connection</AppButton>
  <Teleport to="body">
    <Transition name="dialog">
      <RecordDialog v-if="editing" :draft="editing" @close="editing = null" />
    </Transition>
  </Teleport>
</template>
