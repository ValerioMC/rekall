import { onBeforeUnmount, onMounted } from 'vue'
import { useModalGate } from '@/composables/useModalGate'
import { isTypingTarget } from '@/features/steps/lib/step-navigation'
import { reviewKeyAction, type ReviewKeyAction } from '@/features/review/lib/review-keys'

/** Binds the Review keys while the screen is mounted. They are ignored while a field has focus or a dialog is open, and Enter only when nothing holds focus, so a focused row or button keeps its own Enter. */
export function useReviewKeys(handlers: Readonly<Record<ReviewKeyAction, () => void>>): void {
  const { isModalOpen } = useModalGate()

  function onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || isTypingTarget(event.target) || isModalOpen.value > 0) return
    const action = reviewKeyAction(event)
    if (action === null || (action === 'open' && event.target !== document.body)) return
    event.preventDefault()
    handlers[action]()
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
