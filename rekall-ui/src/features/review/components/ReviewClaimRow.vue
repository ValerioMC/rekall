<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConsoleStore } from '@/stores/console.store'
import { useNow } from '@/composables/useNow'
import StepSeal from '@/components/ui/StepSeal.vue'
import { useReviewClaim } from '@/features/review/composables/useReviewClaim'
import { ageLabel } from '@/common/format/age-label'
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
  <li
    class="claim-row group review-columns relative min-h-11 border-t border-border py-2 first:border-t-0 hover:bg-surface-raised"
    :class="{ 'selected-row': selected }"
    :data-claim-key="item.key"
    :data-selected="selected"
    data-testid="review-item"
  >
    <span class="gutter grid place-items-center" aria-hidden="true">
      <span class="size-5"><StepSeal state="CLAIMED" style="--seal: var(--color-session); --seal-hi: var(--color-session-strong)" /></span>
    </span>
    <button
      type="button"
      class="claim-open min-w-0 text-left text-body font-medium text-text [overflow-wrap:anywhere]"
      :aria-current="selected || undefined"
      data-testid="review-item-open"
      @click="$emit('open')"
    >
      <span data-testid="review-item-title">{{ item.stepTitle ?? 'Handed in whole' }}</span>
      <svg class="ml-1 inline-block size-3.5 align-text-bottom" :class="selected ? 'text-accent' : 'text-text-subtle group-hover:text-text'" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="m6 4 4 4-4 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <span v-if="claim.place.value || claim.facts.value.length" class="facts flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-small text-text-muted">
      <span v-if="claim.place.value" data-testid="review-item-line">Step {{ claim.place.value.number }} of {{ claim.place.value.total }}</span>
      <span v-for="fact in claim.facts.value" :key="fact.id" class="inline-flex items-center gap-1.5" :class="FACT_TONE[fact.tone]" :data-fact="fact.id">
        <span class="size-1.5 rounded-full" :class="FACT_DOT[fact.tone]" aria-hidden="true" />
        {{ fact.text }}
      </span>
    </span>
    <span v-if="item.claimedAt" class="age text-right text-caption tabular-nums text-text-subtle">{{ ageLabel(item.claimedAt, now) }} ago</span>
    <div class="action relative z-10">
      <AppButton v-if="item.stepId" class="w-full" size="sm" :disabled="isRunning" data-testid="review-accept-step" @click="acceptStep">
        Accept step
      </AppButton>
    </div>
  </li>
</template>

<style scoped>
.claim-row { grid-template-areas: 'gutter title title facts age action'; }
.gutter { grid-area: gutter; }
.claim-open { grid-area: title; outline: none; }
.claim-open::after { content: ''; position: absolute; inset: 0; }
.claim-open:focus-visible::after { outline: 2px solid var(--color-accent); outline-offset: -2px; }
.facts { grid-area: facts; }
.age { grid-area: age; }
.action { grid-area: action; }

@container (max-width: 64rem) {
  .claim-row { grid-template-areas: 'gutter title title age action' 'gutter facts facts age action'; }
}

@container (max-width: 39rem) {
  .claim-row { grid-template-areas: 'gutter title age' '. facts facts' '. action action'; row-gap: 6px; }
  .action { justify-self: end; width: 10rem; }
}
</style>
