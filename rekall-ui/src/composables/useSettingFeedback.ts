import { inject, onUnmounted, provide, readonly, ref, type InjectionKey, type Ref } from 'vue'

export interface SettingNotice {
  readonly text: string
  readonly failed: boolean
}

export interface SettingFeedback {
  readonly notice: Readonly<Ref<SettingNotice | null>>
  announce(text: string): void
  announceFailure(text: string): void
  clear(): void
}

const FEEDBACK_MS = 2200

const SHARED_FEEDBACK: InjectionKey<SettingFeedback> = Symbol('setting feedback')

function createSettingFeedback(): SettingFeedback {
  const notice = ref<SettingNotice | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined

  function show(shown: SettingNotice): void {
    clearTimeout(timer)
    notice.value = shown
    timer = setTimeout(clear, FEEDBACK_MS)
  }

  function clear(): void {
    clearTimeout(timer)
    notice.value = null
  }

  onUnmounted(clear)

  return {
    notice: readonly(notice),
    announce: (text) => show({ text, failed: false }),
    announceFailure: (text) => show({ text, failed: true }),
    clear
  }
}

export function provideSettingFeedback(): SettingFeedback {
  const feedback = createSettingFeedback()
  provide(SHARED_FEEDBACK, feedback)
  return feedback
}

export function useSettingFeedback(): SettingFeedback {
  return inject(SHARED_FEEDBACK, createSettingFeedback, true)
}
