<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import CopyAnchorButton from '@/components/console/CopyAnchorButton.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import ReviewClaimRow from '@/features/review/components/ReviewClaimRow.vue'
import ReviewTaskAcceptance from '@/features/review/components/ReviewTaskAcceptance.vue'
import type { ReviewTaskGroup } from '@/features/review/lib/review-groups'
import { useConsoleStore } from '@/stores/console.store'
import type { ReviewItem } from '@/features/catalog/model/review'

const props = defineProps<{ group: ReviewTaskGroup; selectedKey: string | null }>()
defineEmits<{ open: [item: ReviewItem] }>()

const store = useConsoleStore()
const { isRunning, run } = useAsyncAction()
const confirmation = ref<{ whole: boolean; revision: string } | null>(null)
const headingId = useId()
const blockedId = useId()
const task = computed(() => store.tasks.find((candidate) => candidate.id === props.group.taskId))
const whole = computed(() => props.group.items.some((item) => item.stepId === null))
const unfinished = computed(() => store.steps.filter(
  (step) => step.taskId === props.group.taskId && (step.state === 'OPEN' || step.state === 'RUNNING')
).length)
const blocked = computed(() => !whole.value && unfinished.value > 0)

function confirmTask(): void {
  if (!task.value || blocked.value || isRunning.value) return
  confirmation.value = { whole: whole.value, revision: task.value.updatedAt }
}

async function acceptTask(): Promise<void> {
  const request = confirmation.value
  if (!request || isRunning.value || blocked.value) return
  const accepted = await run(async () => {
    if (request.whole) {
      await store.decideTaskClaim(props.group.taskId, { action: 'accept', revision: request.revision })
      await store.rereadTimerStoppedByAccept(props.group.taskId)
    } else {
      await store.acceptTask(props.group.taskId)
    }
    return true
  }, 'Task accepted')
  if (!accepted) return
  confirmation.value = null
  if (!request.whole) await run(() => store.reconcileSteps())
}
</script>

<template>
  <section class="review-task" :aria-labelledby="headingId" data-testid="review-group">
    <header class="task-head review-columns min-h-11 border-b border-border py-2">
      <div class="name flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <h3 :id="headingId" class="min-w-0 text-body font-semibold text-text [overflow-wrap:anywhere]" data-testid="review-group-title">
          {{ group.taskTitle }}
        </h3>
        <span class="inline-flex items-center gap-1 font-mono text-caption text-anchor">
          {{ group.anchor }}
          <CopyAnchorButton :anchor="group.anchor" class="!size-5" />
        </span>
      </div>
      <span v-if="blocked" :id="blockedId" class="note text-caption text-text-subtle">
        {{ unfinished === 1 ? '1 step is still open or running' : `${unfinished} steps are still open or running` }}
      </span>
      <div class="action">
        <AppButton
          class="w-full"
          size="sm"
          :disabled="blocked || isRunning"
          :aria-describedby="blocked ? blockedId : undefined"
          data-testid="review-accept-task"
          @click="confirmTask"
        >
          Accept task
        </AppButton>
      </div>
    </header>
    <ul>
      <ReviewClaimRow v-for="item in group.items" :key="item.key" :item="item" :selected="item.key === selectedKey" @open="$emit('open', item)" />
    </ul>
    <ReviewTaskAcceptance
      v-if="confirmation"
      :task-id="group.taskId"
      :title="group.taskTitle"
      :anchor="group.anchor"
      :company="task?.companyName ?? ''"
      :project="task?.projectTitle ?? ''"
      :whole="confirmation.whole"
      :busy="isRunning"
      :blocked="blocked"
      @cancel="confirmation = null"
      @confirm="acceptTask"
    />
  </section>
</template>

<style scoped>
.review-task + .review-task { border-top: 1px solid var(--color-border-strong); }
.task-head { grid-template-areas: '. name name note note action'; }
.name { grid-area: name; }
.note { grid-area: note; }
.action { grid-area: action; }

@container (max-width: 64rem) {
  .task-head { grid-template-areas: '. name name name action' '. note note note action'; }
}

@container (max-width: 39rem) {
  .task-head { grid-template-areas: '. name name' '. note note' '. action action'; row-gap: 6px; }
  .action { justify-self: end; width: 10rem; }
}
</style>
