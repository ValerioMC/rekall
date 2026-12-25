import { ref } from 'vue'
import { ApiError } from '@/api/client'
import { useToastStore } from '@/stores/toast.store'

/** A save whose taken name belongs on its field; any other refusal is a toast. */
export function useConflictField() {
  const toast = useToastStore()
  const conflict = ref<string | null>(null)
  const saving = ref(false)

  async function attempt<T>(save: () => Promise<T>, notice: string): Promise<T | null> {
    saving.value = true
    conflict.value = null
    try {
      const saved = await save()
      toast.notify(notice)
      return saved
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) conflict.value = error.message
      else toast.notifyError(error)
      return null
    } finally {
      saving.value = false
    }
  }

  return { conflict, saving, attempt }
}
