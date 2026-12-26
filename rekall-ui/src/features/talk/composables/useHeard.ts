import { onScopeDispose, readonly, ref, shallowRef, watch, type Ref } from 'vue'
import { bringsNewWord, noWordArrivesAfter, soundCountsFrom, type Heard } from '@/features/talk/lib/turn'
import { useDictationStore } from '@/features/voice/store/dictation.store'

export interface HeardPerson {
  readonly heard: Readonly<Ref<Heard>>
  readonly hasFinished: Readonly<Ref<boolean>>
}

export function useHeard(dottedWords: () => string): HeardPerson {
  const dictation = useDictationStore()
  const heard = shallowRef<Heard>({ isSpeaking: false, soundSince: null, quietSince: null, lastWordAt: null })
  const hasFinished = ref(true)
  let timer: ReturnType<typeof setTimeout> | undefined

  function refresh(): void {
    clearTimeout(timer)
    const wait = noWordArrivesAfter(heard.value) - Date.now()
    hasFinished.value = wait <= 0 && dottedWords() === ''
    if (wait > 0) timer = setTimeout(refresh, wait)
  }

  watch(
    () => ({ isSpeaking: dictation.isSpeaking, quietSince: dictation.quietSince, words: dottedWords() }),
    ({ isSpeaking, quietSince, words }, previous) => {
      const now = Date.now()
      const before = heard.value
      heard.value = {
        isSpeaking,
        quietSince,
        soundSince: isSpeaking && !before.isSpeaking ? soundCountsFrom(before, now) : before.soundSince,
        lastWordAt: bringsNewWord(previous?.words ?? '', words) ? now : before.lastWordAt
      }
      refresh()
    },
    { immediate: true, flush: 'sync' }
  )
  onScopeDispose(() => clearTimeout(timer))

  return { heard: readonly(heard), hasFinished: readonly(hasFinished) }
}
