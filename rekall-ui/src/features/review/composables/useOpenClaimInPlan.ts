import { useRouter } from 'vue-router'
import { useConsoleStore } from '@/stores/console.store'
import type { ReviewItem } from '@/features/catalog/model/review'

/** Opens the Plan tab of the claim's task, with the claimed step open when it has one. */
export function useOpenClaimInPlan(): (item: ReviewItem) => void {
  const router = useRouter()
  const store = useConsoleStore()
  return (item) => {
    if (item.stepId) store.openStep(item.taskId, item.stepId)
    void router.push({ name: 'task', params: { id: item.taskId, tab: 'plan' } })
  }
}
