import { ref } from 'vue'
import { ApiError } from '@/api/client'
import { useToastStore } from '@/stores/toast.store'

export function useConflictField(options: { readonly showsRefusal?: boolean } = {}) {
  const toast = useToastStore()
  const conflict = ref<string | null>(null)
  const refusal = ref<string | null>(null)
  const saving = ref(false)

  function report(error: unknown): void {
    if (error instanceof ApiError && error.status === 409) conflict.value = error.message
    else if (error instanceof ApiError && error.status === 400 && options.showsRefusal) refusal.value = error.message
    else toast.notifyError(error)
  }

  async function attempt<T>(save: () => Promise<T>, notice: string): Promise<T | null> {
    saving.value = true
    conflict.value = null
    refusal.value = null
    try {
      const saved = await save()
      toast.notify(notice)
      return saved
    } catch (error) {
      report(error)
      return null
    } finally {
      saving.value = false
    }
  }

  return { conflict, refusal, saving, attempt }
}
