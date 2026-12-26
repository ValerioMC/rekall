import { isSilent, saysSomething } from '@/features/talk/lib/passages'
import type { Passage, PointedElement, SaidPassage, TalkPlace } from '@/features/talk/model/talk'
import { LANGUAGE_NAME, type VoiceLanguage } from '@/features/voice/model/voice'

const TALK_MARK = '[Talk]'

/** The one message a draft is sent as; empty when nothing was said or pointed at. */
export function talkMessage(passages: readonly Passage[], aloudIn: VoiceLanguage | null): string {
  const blocks = passages.filter(saysSomething).map(passageBlock)
  return blocks.length === 0 ? '' : [messageHeading(aloudIn), ...blocks].join('\n\n')
}

function messageHeading(aloudIn: VoiceLanguage | null): string {
  return aloudIn === null ? TALK_MARK : `${TALK_MARK}\nAloud: ${LANGUAGE_NAME[aloudIn]}`
}

function passageBlock(passage: Passage): string {
  const lines = [...placeLines(passage.place), ...pointedLines(passage.pointed)]
  return (isSilent(passage) ? lines : [...lines, `Said: ${passage.words.trim()}`]).join('\n')
}

function placeLines({ title, context, anchor, address }: TalkPlace): string[] {
  const at = context === null ? `At: ${title}` : `At: ${title} (${context})`
  return [at, ...(anchor === null ? [] : [`Anchor: ${anchor}`]), `Address: ${address}`]
}

function pointedLines(pointed: PointedElement | null): string[] {
  if (!pointed) return []
  const { label, tag, testId, text } = pointed
  const source = testId === null ? tag : `${tag}, ${testId}`
  return [`Pointed at: "${label}" (${source})`, ...(text === null ? [] : [`Text: "${text}"`])]
}

export function isTalkMessage(text: string): boolean {
  return text.startsWith(`${TALK_MARK}\n`)
}

/** The passages of a message `talkMessage` wrote, to show it by its places and words. */
export function saidPassages(message: string): readonly SaidPassage[] {
  const [, ...blocks] = message.split(/\n\n(?=At: )/)
  return blocks.map(saidPassage)
}

function saidPassage(block: string): SaidPassage {
  const wordsStart = block.search(/^Said: /m)
  const heading = wordsStart < 0 ? block : block.slice(0, wordsStart)
  return {
    place: saidPlace(heading),
    pointed: saidPointed(heading),
    words: wordsStart < 0 ? '' : block.slice(wordsStart + 'Said: '.length).trim()
  }
}

function saidPlace(heading: string): TalkPlace {
  const at = lineOf(heading, 'At') ?? ''
  const [, title = at, context = null] = /^(.*) \(([^()]*)\)$/.exec(at) ?? []
  return { title, context, anchor: lineOf(heading, 'Anchor'), address: lineOf(heading, 'Address') ?? '' }
}

function saidPointed(heading: string): PointedElement | null {
  const [, label, tag, testId = null] = /^"(.*)" \(([^,()]+)(?:, (.*))?\)$/.exec(lineOf(heading, 'Pointed at') ?? '') ?? []
  if (label === undefined || tag === undefined) return null
  return { label, tag, testId, text: lineOf(heading, 'Text')?.slice(1, -1) ?? null }
}

function lineOf(heading: string, name: string): string | null {
  return new RegExp(`^${name}: (.*)$`, 'm').exec(heading)?.[1] ?? null
}
