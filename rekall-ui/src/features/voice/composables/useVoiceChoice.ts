import { computed, type WritableComputedRef } from 'vue'
import { useSettingFeedback } from '@/composables/useSettingFeedback'

export function useVoiceChoice<Value>(read: () => Value, save: (value: Value) => boolean): WritableComputedRef<Value> {
  const { announce, announceFailure } = useSettingFeedback()

  return computed({
    get: () => read(),
    set: (value) => {
      if (save(value)) announce('Saved')
      else announceFailure('Could not save your choice')
    }
  })
}
