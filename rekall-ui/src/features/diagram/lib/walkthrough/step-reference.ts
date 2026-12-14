import type { WalkthroughBeat } from './walkthrough-beats'

/** A step named in an explanation: message `message` of sheet `sheet`, written `#n` on sheet 0 and `s#n` on sheet s. */
export interface StepReference {
  readonly sheet: number
  readonly message: number
}

const REFERENCE = /^(?:(\d+))?#(\d+)$/

export function parseStepReference(text: string): StepReference | null {
  const match = REFERENCE.exec(text.trim())
  if (!match) return null
  const message = Number(match[2])
  return message > 0 ? { sheet: Number(match[1] ?? 0), message } : null
}

/** The beat a reference plays on the open sheet, counting a folded reply as its call; -1 when it names another sheet or no beat. */
export function beatIndexOfReference(beats: readonly WalkthroughBeat[], text: string, sheetIndex: number): number {
  const reference = parseStepReference(text)
  if (reference === null || reference.sheet !== sheetIndex) return -1
  return beats.findIndex((beat) => beat.message.number === reference.message || beat.foldedReply === reference.message)
}

/** Whether a reference names this beat of the open sheet. */
export function namesBeat(text: string, beat: WalkthroughBeat, sheetIndex: number): boolean {
  const reference = parseStepReference(text)
  return reference !== null && reference.sheet === sheetIndex && (reference.message === beat.message.number || reference.message === beat.foldedReply)
}
