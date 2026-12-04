import { defineStore } from 'pinia'
import { ref } from 'vue'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'

type PendingSendBack = { subject: string; run: () => void | Promise<void> } |
  { subject: string; taskTitle: string; run: (feedback: string) => Promise<boolean> }

/**
 * Sending work back asks first when Settings says so. Every send back goes through `guard`, and
 * the one dialog mounted by Bootstrap shows what is pending.
 */
export const useSendBackGuardStore = defineStore('sendBackGuard', () => {
  const preferences = usePreferencesStore()
  const pending = ref<PendingSendBack | null>(null)
  const confirming = ref(false)

  async function guard(subject: string, run: () => void | Promise<void>): Promise<void> {
    if (!preferences.reviewConfirmSendBack) {
      await run()
      return
    }
    pending.value = { subject, run }
  }

  function ask(subject: string, run: (feedback: string) => Promise<boolean>, taskTitle: string): void {
    pending.value = { subject, run, taskTitle }
  }

  async function confirm(feedback = ''): Promise<void> {
    const waiting = pending.value
    if (!waiting || confirming.value) return
    confirming.value = true
    try {
      if ('taskTitle' in waiting) {
        if (await waiting.run(feedback) && pending.value === waiting) pending.value = null
      } else {
        pending.value = null
        await waiting.run()
      }
    } finally {
      confirming.value = false
    }
  }

  function cancel(): void {
    if (!confirming.value) pending.value = null
  }

  return { pending, confirming, guard, ask, confirm, cancel }
})
