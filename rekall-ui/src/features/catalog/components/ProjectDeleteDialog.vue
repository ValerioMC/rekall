<script setup lang="ts">
import { computed } from 'vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { plural } from '@/features/connection/lib/connection-impact'
import { useConsoleStore } from '@/stores/console.store'
import type { Project } from '@/features/catalog/model/catalog'

/** Asks before a project goes, with everything under it, and deletes it on yes. */
const props = defineProps<{ project: Project }>()
const emit = defineEmits<{ cancel: []; deleted: [] }>()

const store = useConsoleStore()
const { isRunning, run } = useAsyncAction()

const blast = computed(() => `${plural(props.project.taskCount, 'task')} · every note left on nothing`)

async function confirm(): Promise<void> {
  const removed = await run(async () => {
    await store.deleteProject(props.project.id)
    return true
  }, `Deleted ${props.project.title}`)
  if (removed) emit('deleted')
  else emit('cancel')
}
</script>

<template>
  <AppConfirm
    :title="`Delete ${project.title}?`"
    :body="`Under ${project.companyName}. Everything underneath goes with it. This is not recoverable.`"
    :blast="blast"
    confirm-label="Delete project"
    :busy="isRunning"
    @cancel="emit('cancel')"
    @confirm="confirm"
  />
</template>
