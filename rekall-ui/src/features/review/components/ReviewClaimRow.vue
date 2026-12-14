<script setup lang="ts">
import { useNow } from '@/composables/useNow'
import StepSeal from '@/features/steps/components/StepSeal.vue'
import { useReviewClaim } from '@/features/review/composables/useReviewClaim'
import { ageLabel } from '@/features/task/lib/age-label'
import type { ReviewItem } from '@/features/catalog/model/review'
import type { ClaimFactTone } from '@/features/review/lib/review-claim-facts'

/**
 * One claim waiting under its task. Pressing it opens the Plan tab on that step, where it is read
 * and decided; the selected row carries the only key, so the next claim is the one that asks.
 */
const props = defineProps<{ item: ReviewItem; selected: boolean }>()

defineEmits<{ open: [] }>()

const MINUTE_MS = 60_000

const claim = useReviewClaim(() => props.item)
const now = useNow(MINUTE_MS)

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
  <li class="border-t border-border first:border-t-0" :data-claim-key="item.key" :data-selected="selected" data-testid="review-item">
    <button
      type="button"
      class="focus-ring flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-(--motion-quick)"
      :class="selected ? 'bg-surface-raised' : 'hover:bg-surface-raised'"
      :aria-current="selected || undefined"
      data-testid="review-item-open"
      @click="$emit('open')"
    >
      <span class="size-5.5 shrink-0" aria-hidden="true"><StepSeal state="CLAIMED" /></span>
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
      <span
        v-if="selected"
        class="key-gold inline-flex h-8 shrink-0 items-center gap-1.5 rounded-control px-3.5 text-body font-semibold"
        data-testid="review-open-key"
      >
        {{ claim.place.value ? `Review step ${claim.place.value.number}` : 'Review' }}
        <kbd class="font-mono text-micro">↵</kbd>
      </span>
    </button>
  </li>
</template>
