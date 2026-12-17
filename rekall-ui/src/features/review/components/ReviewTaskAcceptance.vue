<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { latestRunsOfStep, failedRuns } from '@/features/check/lib/check-results'
import { useChecksStore } from '@/features/check/store/checks.store'
import type { TaskId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'

const props = defineProps<{
  taskId: TaskId
  title: string
  anchor: string
  company: string
  project: string
  whole: boolean
  busy: boolean
  blocked: boolean
}>()
defineEmits<{ cancel: []; confirm: [] }>()

const cancelButton = ref<InstanceType<typeof AppButton> | null>(null)
const store = useConsoleStore()
const checks = useChecksStore()
const failed = computed(() => {
  const results = checks.resultsOf(props.taskId)
  return store.steps.some((step) =>
    step.taskId === props.taskId && step.state === 'CLAIMED' && failedRuns(latestRunsOfStep(results, step.id)).length > 0
  )
})

onMounted(async () => {
  await nextTick()
  ;(cancelButton.value?.$el as HTMLElement | undefined)?.focus()
})
</script>

<template>
  <Teleport to="body">
    <AppDialog :label="`Accept ${title}?`" role="alertdialog" panel-class="max-w-[27rem]" :dismissible="!busy" return-focus @dismiss="$emit('cancel')">
      <div class="space-y-2 p-4.5">
        <h2 class="text-title font-semibold text-text [overflow-wrap:anywhere]">Accept {{ title }}?</h2>
        <p class="text-small text-text-muted [overflow-wrap:anywhere]">
          {{ project }}<template v-if="company"> · {{ company }}</template> · <code class="text-anchor">{{ anchor }}</code>
        </p>
        <p class="text-body text-text-muted">
          {{ whole ? 'This task was handed in as a whole.' : 'Every claimed step will be accepted together.' }}
        </p>
        <p v-if="failed" class="text-body text-danger">A claimed step has a failed check.</p>
        <p v-if="blocked" class="text-body text-text-muted">A step is still open or running.</p>
        <div class="flex justify-end gap-2 pt-2">
          <AppButton ref="cancelButton" size="sm" :disabled="busy" data-testid="review-accept-cancel" @click="$emit('cancel')">Cancel</AppButton>
          <AppButton
            size="sm"
            variant="primary"
            :disabled="blocked"
            :loading="busy"
            data-testid="review-accept-confirm"
            @click="$emit('confirm')"
          >
            Accept task
          </AppButton>
        </div>
      </div>
    </AppDialog>
  </Teleport>
</template>
