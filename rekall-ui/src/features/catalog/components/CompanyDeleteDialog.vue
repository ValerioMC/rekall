<script setup lang="ts">
import { computed } from 'vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { plural } from '@/features/connection/lib/connection-impact'
import { useConsoleStore } from '@/stores/console.store'
import type { Company } from '@/features/catalog/model/catalog'

/** Asks before a company goes, with its projects and tasks, and deletes it on yes. */
const props = defineProps<{ company: Company }>()
const emit = defineEmits<{ cancel: []; deleted: [] }>()

const store = useConsoleStore()
const { run } = useAsyncAction()

const blast = computed(
  () =>
    `${plural(props.company.projectCount, 'project')} · ${plural(props.company.taskCount, 'task')} · the notes it and its projects own`
)

async function confirm(): Promise<void> {
  const removed = await run(async () => {
    await store.deleteCompany(props.company.id)
    return true
  }, `Deleted ${props.company.name}`)
  if (removed) emit('deleted')
  else emit('cancel')
}
</script>

<template>
  <AppConfirm
    :title="`Delete ${company.name}?`"
    body="Everything underneath goes with it. This is not recoverable."
    :blast="blast"
    confirm-label="Delete company"
    @cancel="emit('cancel')"
    @confirm="confirm"
  />
</template>
