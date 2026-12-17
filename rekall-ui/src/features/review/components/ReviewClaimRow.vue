<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConsoleStore } from '@/stores/console.store'
import { useNow } from '@/composables/useNow'
import StepSeal from '@/features/steps/components/StepSeal.vue'
import { useReviewClaim } from '@/features/review/composables/useReviewClaim'
import { ageLabel } from '@/features/task/lib/age-label'
import type { ReviewItem } from '@/features/catalog/model/review'
import type { ClaimFactTone } from '@/features/review/lib/review-claim-facts'

const props = defineProps<{ item: ReviewItem; selected: boolean }>()

defineEmits<{ open: [] }>()

const MINUTE_MS = 60_000

const claim = useReviewClaim(() => props.item)
const now = useNow(MINUTE_MS)
const store = useConsoleStore()
const { isRunning, run } = useAsyncAction()

async function acceptStep(): Promise<void> {
  const step = store.steps.find((candidate) => candidate.id === props.item.stepId)
  if (step?.state !== 'CLAIMED' || isRunning.value) return
  await run(async () => {
    await store.decideStepClaim(step.id, { action: 'accept', revision: step.updatedAt })
    await store.rereadTimerStoppedByAccept(step.taskId)
  }, 'Step accepted')
}

const FACT_TONE: Readonly<Record<ClaimFactTone, string>> = {
  plain: 'text-text-muted',
  ok: 'text-text-muted',
  bad: 'text-danger',
  warn: 'text-warn'
}
const FACT_DOT: Readonly<Record<ClaimFactTone, string>> = {
  plain: 'bg-text-subtle',
  ok: 'bg-safe',
  bad: 'bg-danger',
  warn: 'bg-warn'
}
</script>

<template>
  <li class="claim-row flex items-center gap-x-3 border-t border-border pr-4 first:border-t-0 hover:bg-surface-raised" :class="{ 'bg-surface-raised': selected }" :data-claim-key="item.key" :data-selected="selected" data-testid="review-item">
    <button
      type="button"
      class="claim-body focus-ring flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left"
      :aria-current="selected || undefined"
      data-testid="review-item-open"
      @click="$emit('open')"
    >
      <span class="size-5.5 shrink-0" aria-hidden="true"><StepSeal state="CLAIMED" style="--seal: var(--color-session); --seal-hi: var(--color-session-strong)" /></span>
      <span class="min-w-0 flex-1">
        <span class="block text-body font-medium text-text [overflow-wrap:anywhere]" data-testid="review-item-title">
          {{ item.stepTitle ?? 'Handed in whole' }}
        </span>
        <span v-if="claim.place.value || claim.facts.value.length" class="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-small text-text-muted">
          <span v-if="claim.place.value" data-testid="review-item-line">Step {{ claim.place.value.number }} of {{ claim.place.value.total }}</span>
          <span v-for="fact in claim.facts.value" :key="fact.id" class="inline-flex items-center gap-1.5" :class="FACT_TONE[fact.tone]" :data-fact="fact.id">
            <span class="size-1.5 rounded-full" :class="FACT_DOT[fact.tone]" aria-hidden="true" />
            {{ fact.text }}
          </span>
        </span>
      </span>
      <span v-if="item.claimedAt" class="shrink-0 text-caption tabular-nums text-text-subtle">{{ ageLabel(item.claimedAt, now) }} ago</span>
    </button>
    <div class="claim-actions grid shrink-0 grid-cols-[6rem_4.5rem] items-center gap-2">
      <AppButton
        v-if="item.stepId"
        class="col-start-1"
        size="sm"
        :disabled="isRunning"
        data-testid="review-accept-step"
        @click="acceptStep"
      >
        Accept step
      </AppButton>
      <button
        type="button"
        class="focus-ring col-start-2 inline-flex h-7 items-center justify-center gap-1.5 rounded-control text-small hover:bg-surface-hover hover:text-text"
        :class="selected ? 'text-accent' : 'text-text-muted'"
        :data-testid="selected ? 'review-open-key' : 'review-details'"
        :aria-label="`Details for ${item.stepTitle ?? item.taskTitle}`"
        @click="$emit('open')"
      >
        Details
        <svg class="size-2" viewBox="0 0 8 8" fill="none" aria-hidden="true">
          <path d="m3 1.5 2.5 2.5L3 6.5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    </div>
  </li>
</template>

<style scoped>
@container (max-width: 39rem) {
  .claim-row { flex-wrap: wrap; }
  .claim-body { flex-basis: 100%; }
  .claim-actions { margin: 0 0 0.625rem auto; }
}
</style>
