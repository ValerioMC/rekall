import { computed, onScopeDispose, readonly, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import { keepsListening, type MicrophoneState } from '@/features/talk/composables/useTalkMicrophone'
import { fillOf, fullAt, type PauseFill } from '@/features/talk/lib/pause-fill'
import { turnOf, type Heard, type Turn, type TurnPhase } from '@/features/talk/lib/turn'
import { isAutoSendOn, readSendingPause } from '@/features/voice/lib/voice-storage'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import type { ProjectId } from '@/model/branded'

export interface AutoSendSources {
  readonly projectId: () => ProjectId
  readonly microphone: () => MicrophoneState
  readonly heard: () => Heard
  readonly dottedWords: () => string
  readonly hasSettledWords: () => boolean
  readonly takesMessages: () => boolean
  readonly isPointing: () => boolean
  readonly send: () => Promise<boolean>
}

export interface AutoSend {
  readonly phase: ComputedRef<TurnPhase | null>
  readonly fill: Readonly<Ref<PauseFill | null>>
  hold: () => void
  sendNow: () => void
}

interface Scene {
  readonly isOn: boolean
  readonly pauseMs: number
  readonly isListening: boolean
  readonly isPointing: boolean
  readonly isFree: boolean
  readonly hasSettledWords: boolean
  readonly dottedWords: string
  readonly heard: Heard
}

export function useAutoSend(talk: AutoSendSources): AutoSend {
  const dictation = useDictationStore()
  const isSending = ref(false)
  const turn = shallowRef<Turn | null>(null)
  const fill = shallowRef<PauseFill | null>(null)
  let freeSince: number | null = null
  let heldAt: number | null = null
  let sendAskedAt: number | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const scene = computed<Scene>(() => ({
    isOn: isAutoSendOn(talk.projectId()) && talk.microphone() !== 'none',
    pauseMs: Number(readSendingPause(talk.projectId())) * 1000,
    isListening: keepsListening(talk.microphone()),
    isPointing: talk.isPointing(),
    isFree: talk.takesMessages() && !dictation.isResting && !isSending.value,
    hasSettledWords: talk.hasSettledWords(),
    dottedWords: talk.dottedWords(),
    heard: talk.heard()
  }))

  function follow(current: Scene, previous: Scene | undefined): void {
    const now = Date.now()
    if (current.isFree !== previous?.isFree) freeSince = current.isFree ? now : null
    if (hasWords(current) && changesHands(current, previous)) heldAt = now
    refresh()
  }

  function refresh(): void {
    clearTimeout(timer)
    const now = Date.now()
    const next = scene.value.isOn ? turnAt(now) : null
    turn.value = next
    fill.value = next && (isSending.value ? (fill.value ?? fullAt(now)) : fillOf(next, fill.value, now))
    if (next?.phase === 'over') void send()
    else if (next && next.changesAt !== null) timer = setTimeout(refresh, next.changesAt - now)
  }

  function turnAt(now: number): Turn {
    const { pauseMs, heard, isListening, isPointing, hasSettledWords, dottedWords } = scene.value
    return turnOf({
      now,
      pauseMs,
      heard,
      hasSettledWords,
      hasDottedWords: dottedWords !== '',
      isListening,
      isPointing,
      heldAt,
      freeSince,
      sendAskedAt
    })
  }

  async function send(): Promise<void> {
    heldAt = null
    sendAskedAt = null
    isSending.value = true
    const isSent = await talk.send()
    isSending.value = false
    if (!isSent) hold()
  }

  function sendNow(): void {
    if (!scene.value.isOn || scene.value.dottedWords === '') {
      void send()
      return
    }
    sendAskedAt ??= Date.now()
    refresh()
  }

  function hold(): void {
    heldAt = Date.now()
    sendAskedAt = null
    refresh()
  }

  watch(scene, follow, { immediate: true })
  onScopeDispose(() => clearTimeout(timer))

  return { phase: computed(() => turn.value?.phase ?? null), fill: readonly(fill), hold, sendNow }
}

function hasWords({ hasSettledWords, dottedWords }: Scene): boolean {
  return hasSettledWords || dottedWords !== ''
}

function changesHands(current: Scene, previous: Scene | undefined): boolean {
  return current.isOn !== previous?.isOn || current.isListening !== previous.isListening || current.isPointing !== previous.isPointing
}
