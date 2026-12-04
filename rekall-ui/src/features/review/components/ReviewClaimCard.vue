<script setup lang="ts">
import CopyAnchorButton from '@/components/console/CopyAnchorButton.vue'
import AppButton from '@/components/ui/AppButton.vue'
import ReviewClaimBody from '@/features/review/components/ReviewClaimBody.vue'
import StepSeal from '@/features/steps/components/StepSeal.vue'
import { useReviewClaim } from '@/features/review/composables/useReviewClaim'
import { ageLabel } from '@/features/task/lib/age-label'
import { useNow } from '@/composables/useNow'
import type { ReviewDecisionKind } from '@/features/review/composables/useReviewDecisions'
import type { ReviewItem } from '@/features/catalog/model/review'
import type { ClaimFactTone } from '@/features/review/lib/review-claim-facts'

/**
 * One claim in the feed: what is waiting, what was found on it, and the keys to decide it. The
 * open claim also carries the evidence; the others say it in a line, so no decision needs a second screen.
 */
const props = withDefaults(defineProps<{ item: ReviewItem; open: boolean; deciding?: ReviewDecisionKind | null; blocked?: boolean }>(), {
  deciding: null
})

defineEmits<{ open: []; accept: []; 'send-back': [] }>()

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
  <article
    v-if="claim.task.value"
    class="scroll-mt-36 border-b border-border px-4 py-3 last:border-b-0"
    :class="open ? 'bg-surface-raised' : 'bg-surface hover:bg-surface-raised'"
    :data-claim-key="item.key"
    :data-open="open"
    :data-deciding="deciding ?? undefined"
    data-testid="review-item"
  >
    <div class="grid grid-cols-[22px_minmax(0,1fr)] items-start gap-x-3 gap-y-2 sm:grid-cols-[22px_minmax(0,1fr)_auto]">
      <span class="mt-0.5 size-5.5" aria-hidden="true"><StepSeal v-if="open" state="CLAIMED" /></span>
      <div class="min-w-0">
        <button
          type="button"
          class="focus-ring block max-w-full scroll-mt-36 rounded-key text-left text-title font-semibold text-text [overflow-wrap:anywhere]"
          :class="!open && 'hover:underline decoration-border-strong underline-offset-3'"
          :aria-expanded="open"
          data-testid="review-item-title"
          @click="$emit('open')"
        >
          {{ item.taskTitle }}
        </button>
        <p v-if="item.stepTitle" class="mt-0.5 text-body text-text-muted [overflow-wrap:anywhere]">{{ item.stepTitle }}</p>
        <p class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-small text-text-muted">
          <span class="inline-flex min-w-0 max-w-full items-center gap-1 font-mono text-caption text-anchor [overflow-wrap:anywhere]">
            {{ item.anchor }}
            <CopyAnchorButton :anchor="item.anchor" class="!size-5" />
          </span>
          <span data-testid="review-item-line">{{ claim.line.value }}</span>
          <span class="text-text-subtle">{{ item.claimedAt ? `claimed ${ageLabel(item.claimedAt, now)} ago` : '' }}</span>
        </p>
        <ul v-if="claim.facts.value.length" class="mt-1.5 flex flex-wrap items-center gap-x-4.5 gap-y-1 text-small" data-testid="review-facts">
          <li v-for="fact in claim.facts.value" :key="fact.id" class="inline-flex items-center gap-1.5" :class="FACT_TONE[fact.tone]" :data-fact="fact.id">
            <span class="size-1.5 rounded-full" :class="FACT_DOT[fact.tone]" aria-hidden="true" />
            {{ fact.text }}
          </li>
        </ul>
      </div>
      <div v-if="open" class="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-3">
        <AppButton
          variant="secondary"
          aria-keyshortcuts="S"
          :disabled="blocked"
          :loading="deciding === 'send-back'"
          data-testid="review-send-back"
          @click="$emit('send-back')"
        >
          Send back
          <kbd class="font-mono text-micro text-text-subtle">S</kbd>
        </AppButton>
        <AppButton
          variant="primary"
          aria-keyshortcuts="A"
          :disabled="blocked"
          :loading="deciding === 'accept'"
          data-testid="review-accept"
          @click="$emit('accept')"
        >
          {{ item.stepId ? 'Accept' : 'Accept task' }}
          <kbd class="font-mono text-micro">A</kbd>
        </AppButton>
      </div>
    </div>
    <Transition name="disclosure">
      <ReviewClaimBody v-if="open" :task="claim.task.value" :claim="claim" />
    </Transition>
  </article>
</template>
