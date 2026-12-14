import { computed, type ComputedRef } from 'vue'
import { useChecksStore } from '@/features/check/store/checks.store'
import { latestRunsOfStep } from '@/features/check/lib/check-results'
import { stepNumberOf } from '@/features/deviations/model/deviation'
import { useDeviationsStore } from '@/features/deviations/store/deviations.store'
import { claimFacts, type ClaimFact } from '@/features/review/lib/review-claim-facts'
import { useConsoleStore } from '@/stores/console.store'
import type { ReviewItem } from '@/features/catalog/model/review'

export interface ReviewClaim {
  /** Where the claimed step sits on its plan; null for a task handed in whole. */
  readonly place: ComputedRef<{ readonly number: number; readonly total: number } | null>
  readonly facts: ComputedRef<readonly ClaimFact[]>
}

/** What a queue row says about its claim before it is opened: where it sits and what was found on it. */
export function useReviewClaim(item: () => ReviewItem): ReviewClaim {
  const store = useConsoleStore()
  const checks = useChecksStore()
  const deviations = useDeviationsStore()

  const taskSteps = computed(() => store.steps.filter((candidate) => candidate.taskId === item().taskId).sort((a, b) => a.position - b.position))
  const step = computed(() => taskSteps.value.find((candidate) => candidate.id === item().stepId) ?? null)
  const place = computed(() => {
    const number = step.value ? stepNumberOf(step.value, taskSteps.value) : null
    return number === null ? null : { number, total: taskSteps.value.filter((candidate) => candidate.state !== 'DRAFT').length }
  })
  const runs = computed(() => (step.value ? latestRunsOfStep(checks.resultsOf(item().taskId), step.value.id) : []))
  const commitCount = computed(() => store.commitReferences.filter((reference) => step.value !== null && reference.stepId === step.value.id).length)
  const hasDeviation = computed(() => deviations.of(item().taskId).some((candidate) => candidate.stepNumber === place.value?.number))
  const facts = computed(() => claimFacts({ runs: runs.value, commitCount: commitCount.value, hasDeviation: hasDeviation.value }))

  return { place, facts }
}
