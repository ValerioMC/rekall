import { isSilent } from '@/features/talk/lib/passages'
import type { Passage, PointedElement, TalkPlace } from '@/features/talk/model/talk'

const TALK_MARK = '[Talk]'

/** The one message a draft is sent as; empty when nothing was said or pointed at. */
export function talkMessage(passages: readonly Passage[]): string {
  const blocks = passages.filter((passage) => passage.pointed !== null || !isSilent(passage)).map(passageBlock)
  return blocks.length === 0 ? '' : [TALK_MARK, ...blocks].join('\n\n')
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
