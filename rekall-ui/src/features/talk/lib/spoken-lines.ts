import type { TalkEntry } from '@/features/talk/lib/talk-entries'
import { spokenSentences } from '@/features/voice/lib/spoken-sentences'
import type { VoiceLanguage } from '@/features/voice/model/voice'

export type SpokenPlace =
  | { readonly kind: 'sentence'; readonly answer: string; readonly shown: readonly string[] }
  | { readonly kind: 'request' }

export interface SpokenLine {
  readonly id: string
  readonly text: string
  readonly place: SpokenPlace
}

export interface AnswerInTurn {
  readonly key: string
  readonly turn: string
  readonly text: string
  readonly complete: boolean
}

export interface ReadableAnswer {
  readonly key: string
  readonly lines: readonly SpokenLine[]
  readonly isWhole: boolean
}

const BEFORE_ANY_MESSAGE = ''

const REQUEST_WAITS: Readonly<Record<VoiceLanguage, string>> = {
  'it-IT': "C'è una richiesta che ti aspetta.",
  'en-US': 'A request is waiting for you.'
}

export function currentTurn(entries: readonly TalkEntry[]): string {
  return entries.filter(({ kind }) => kind !== 'answer').at(-1)?.key ?? BEFORE_ANY_MESSAGE
}

export function answersInTurns(entries: readonly TalkEntry[]): readonly AnswerInTurn[] {
  const answers: AnswerInTurn[] = []
  let turn = BEFORE_ANY_MESSAGE
  for (const entry of entries) {
    if (entry.kind === 'answer') answers.push({ key: entry.key, turn, text: entry.text, complete: entry.complete })
    else turn = entry.key
  }
  return answers
}

export function readableAnswer({ key, text }: AnswerInTurn, isArriving: boolean, language: VoiceLanguage): ReadableAnswer {
  const { sentences, isWhole } = spokenSentences(text, isArriving, language)
  const shown = sentences.map((sentence) => sentence.shown)
  return {
    key,
    isWhole,
    lines: sentences.map((sentence, index) => ({
      id: `${key}:${index}`,
      text: sentence.text,
      place: { kind: 'sentence', answer: key, shown: shown.slice(0, index + 1) }
    }))
  }
}

export function requestLine(requestId: string, language: VoiceLanguage): SpokenLine {
  return { id: `request:${requestId}`, text: REQUEST_WAITS[language], place: { kind: 'request' } }
}
