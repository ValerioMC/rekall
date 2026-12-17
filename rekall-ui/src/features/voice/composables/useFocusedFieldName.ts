import { onMounted, onUnmounted, ref, type Ref } from 'vue'
import { dictationFieldName, focusedDictationField } from '@/features/voice/lib/dictation-field'

/** The name of the field dictation would write into right now, or null when none has focus. */
export function useFocusedFieldName(): Ref<string | null> {
  const name = ref<string | null>(null)

  function read(): void {
    const field = focusedDictationField()
    name.value = field ? dictationFieldName(field) : null
  }

  function readAfterBlur(): void {
    queueMicrotask(read)
  }

  onMounted(() => {
    read()
    document.addEventListener('focusin', read)
    document.addEventListener('focusout', readAfterBlur)
  })

  onUnmounted(() => {
    document.removeEventListener('focusin', read)
    document.removeEventListener('focusout', readAfterBlur)
  })

  return name
}
