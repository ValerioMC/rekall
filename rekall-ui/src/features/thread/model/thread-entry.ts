import type { ToolItem } from '@/features/chat/model/timeline'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { SessionKind } from '@/features/claude/model/terminal'

export type MilestoneKind =
  | 'stepStarted'
  | 'stepClaimed'
  | 'stepAccepted'
  | 'stepSentBack'
  | 'decision'
  | 'deviation'
  | 'wrapup'

interface EntryBase {
  readonly key: string
  /** ISO time the entry belongs at; for the live chat's words it is an estimate inside the session's span. */
  readonly at: string
}

/** A moment worth reading, taken from one of Rekall's own records. */
export interface MilestoneEntry extends EntryBase {
  readonly type: 'milestone'
  readonly kind: MilestoneKind
  readonly stepNumber: number | null
  /** Which pass of the step this is, counted from 1; null on a milestone that belongs to no step pass. */
  readonly pass: number | null
  readonly title: string
  /** The commit subject of a claim, the answer of a decision, the version number of a wrapup. */
  readonly detail: string | null
}

export interface WordsEntry extends EntryBase {
  readonly type: 'words'
  readonly speaker: 'person' | 'model'
  readonly provider: SessionProvider | null
  readonly text: string
  /** False while the model is still writing it. */
  readonly complete: boolean
}

/** A command the session asked to run: still waiting, or refused. */
export interface ApprovalEntry extends EntryBase {
  readonly type: 'approval'
  readonly status: 'asked' | 'denied'
  readonly request: string
  readonly command: string
}

/** The tool work of a stretch of one turn, in plain words, with the calls behind it. */
export interface ActionsEntry extends EntryBase {
  readonly type: 'actions'
  readonly count: number
  readonly summary: string
  readonly items: readonly ToolItem[]
}

/** Where a new session took over; `provider` is null when the console never saw which one ran. */
export interface DividerEntry extends EntryBase {
  readonly type: 'divider'
  readonly ordinal: number
  readonly provider: SessionProvider | null
  /** Null when the console never saw the session. */
  readonly kind: SessionKind | null
  readonly stepNumber: number | null
}

/** What a terminal session left in the thread: only its milestones, and a line saying where the conversation was. */
export interface TerminalStretchEntry extends EntryBase {
  readonly type: 'terminalStretch'
  readonly milestones: readonly MilestoneEntry[]
  readonly line: string
}

export type ChatThreadEntry = WordsEntry | ApprovalEntry | ActionsEntry

export type ThreadEntry = MilestoneEntry | ChatThreadEntry | DividerEntry | TerminalStretchEntry
