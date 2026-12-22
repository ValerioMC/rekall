/** A screen as the person saw it. `anchor` names the task or project it shows, when it shows one. */
export interface TalkPlace {
  readonly title: string
  readonly context: string | null
  readonly anchor: string | null
  readonly address: string
}

export interface PointedElement {
  readonly label: string
  readonly tag: string
  readonly testId: string | null
  readonly text: string | null
}

/** What was said on one screen before moving on or pointing at something else. */
export interface Passage {
  readonly id: string
  readonly place: TalkPlace
  readonly pointed: PointedElement | null
  readonly words: string
}

/** A passage read back from a message that was already sent. */
export type SaidPassage = Omit<Passage, 'id'>
