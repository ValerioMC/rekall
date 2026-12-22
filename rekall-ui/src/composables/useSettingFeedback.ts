import { onUnmounted, ref } from 'vue'

const FEEDBACK_MS = 2200

/** Brief local confirmation that an instant setting took effect, cleared cleanly on unmount. */
export function useSettingFeedback() {
  const message = ref<string | null>(null)
  let timer: ReturnType<typeof setTimeout> | null = null

  function announce(text: string): void {
    message.value = text
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      message.value = null
      timer = null
    }, FEEDBACK_MS)
  }

  function clear(): void {
    if (timer) clearTimeout(timer)
    timer = null
    message.value = null
  }

  onUnmounted(clear)

  return { message, announce, clear }
}
