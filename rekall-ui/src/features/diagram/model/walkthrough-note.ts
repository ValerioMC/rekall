import type { DiagramId, WalkthroughNoteId } from '@/model/branded'

/** Who wrote a note on a step: a person pinned it, or a session answered a question about the step. */
export type WalkthroughNoteAuthor = 'PERSON' | 'SESSION'

/** A note on one walkthrough step: message `message` (`#n`) of sheet `sheet`. Only a session's answer has a question. */
export interface WalkthroughNote {
  readonly id: WalkthroughNoteId
  readonly diagramId: DiagramId
  readonly sheet: number
  readonly message: string
  readonly author: WalkthroughNoteAuthor
  readonly question: string | null
  readonly body: string
  readonly createdAt: string
  readonly updatedAt: string
}

/** A note on that diagram was written or removed. */
export interface WalkthroughNoteStreamEvent {
  readonly diagramId: DiagramId
}

/** The longest note a person can pin, and the longest question a session is asked. */
export const NOTE_MAX_CHARACTERS = 2000
export const QUESTION_MAX_CHARACTERS = 500
