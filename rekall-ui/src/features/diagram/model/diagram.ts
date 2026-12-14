import type { DiagramId, ProjectId, TaskId } from '@/model/branded'

/**
 * A diagram as the server stores it: the scenario it follows and Mermaid sheets a session wrote, each tying the elements it
 * draws to the code that implements them. The console only ever draws it.
 */

export const DIAGRAM_KINDS = [
  'sequence',
  'flowchart',
  'state',
  'class',
  'er',
  'gantt',
  'pie',
  'mindmap',
  'timeline',
  'journey',
  'quadrant',
  'gitgraph',
  'requirement',
  'c4',
  'sankey',
  'xychart',
  'block',
  'packet',
  'architecture',
  'kanban',
  'radar'
] as const

export type DiagramKind = (typeof DIAGRAM_KINDS)[number]

export interface SourceLocation {
  readonly file: string
  readonly startLine: number | null
  readonly endLine: number | null
  readonly symbol: string | null
}

/** Element key (a Mermaid id, or `#n` for a sequence's n-th message) to where it lives. */
export type CodeLinks = Readonly<Record<string, readonly SourceLocation[]>>

/** What the reader is told at one message of a walkthrough; `opens` is the index of the sheet that details the call. */
export interface WalkthroughMessage {
  readonly explain: string | null
  readonly input: string | null
  readonly output: string | null
  readonly opens: number | null
  /** On a failure, the step that raises it, written `#n` or `s#n`. */
  readonly raisedAt: string | null
}

/** How often the scenario runs a loop, and what changes between its passes. */
export interface LoopCount {
  readonly passes: number
  readonly note: string
}

/** How a sequence sheet plays step by step: the participants outside the code, words per `#n`, and the passes of its loops keyed by their first message. */
export interface Walkthrough {
  readonly external: readonly string[]
  readonly messages: Readonly<Record<string, WalkthroughMessage>>
  readonly loops: Readonly<Record<string, LoopCount>>
}

export interface DiagramSheet {
  readonly kind: DiagramKind
  readonly title: string | null
  readonly mermaid: string
  readonly links: CodeLinks
  readonly walkthrough: Walkthrough | null
}

/** A diagram as the gallery lists it: everything but its sheets. */
export interface DiagramSummary {
  readonly id: DiagramId
  readonly projectId: ProjectId
  readonly taskId: TaskId | null
  readonly title: string
  readonly question: string
  readonly kinds: readonly DiagramKind[]
  /** One of its sheets plays as a walkthrough. */
  readonly walkthrough: boolean
  /** The commit its code links describe; none when it was written over uncommitted code or before commits were recorded. */
  readonly commitHash: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

/** The one concrete case a diagram follows: who does what and where, its values, and what they see at the end. */
export interface DiagramScenario {
  readonly situation: string
  readonly example: string
  readonly outcome: string
}

export type ChapterKind = 'story' | 'failure'

/** One of several branches a chapter tells once: the messages `#fromMessage..#toMessage` of its sheet. */
export interface ChapterVariant {
  readonly name: string
  readonly fromMessage: number
  readonly toMessage: number
}

/** What really differs between a chapter's variants, with the steps that show it. */
export interface ChapterDifference {
  readonly topic: string
  readonly text: string
  readonly steps: readonly string[]
}

/** One stage of a walkthrough: the messages `#fromMessage..#toMessage` of sequence sheet `sheet`, read together. */
export interface WalkthroughChapter {
  readonly title: string
  readonly summary: string
  readonly sheet: number
  readonly fromMessage: number
  readonly toMessage: number
  readonly kind: ChapterKind
  readonly variants: readonly ChapterVariant[]
  readonly differences: readonly ChapterDifference[]
}

/** A rule that always holds, with the steps that enforce it (`#n`, `s#n`); none when no single step does. */
export interface Invariant {
  readonly text: string
  readonly steps: readonly string[]
}

/** A domain word a newcomer would look up, with the other spellings it appears in. */
export interface Term {
  readonly term: string
  readonly aliases: readonly string[]
  readonly definition: string
}

/** A value the request creates and carries: where it lives, the step that makes it and the steps that use it. */
export interface WalkthroughObject {
  readonly name: string
  readonly what: string
  readonly example: string | null
  readonly runtime: string | null
  readonly createdAt: string | null
  readonly usedAt: readonly string[]
}

/** What a walkthrough tells a developer before any arrow: the answer, its history, the rules that always hold, its chapters, terms and objects. */
export interface DiagramExplanation {
  readonly answer: string
  readonly provenance: string | null
  readonly invariants: readonly Invariant[]
  readonly chapters: readonly WalkthroughChapter[]
  readonly terms: readonly Term[]
  readonly objects: readonly WalkthroughObject[]
}

export interface Diagram extends DiagramSummary {
  /** None on an imported diagram or one stored before scenarios existed. */
  readonly scenario: DiagramScenario | null
  /** None on an imported diagram or a walkthrough written before walkthroughs answered their question. */
  readonly explanation: DiagramExplanation | null
  readonly sheets: readonly DiagramSheet[]
}

export interface SourceLine {
  readonly number: number
  readonly text: string
}

/** A span of real code with a few lines around it; the highlight is the span itself. */
export interface SourceExcerpt {
  readonly file: string
  readonly language: string | null
  readonly highlightStart: number | null
  readonly highlightEnd: number | null
  readonly totalLines: number
  readonly lines: readonly SourceLine[]
  readonly truncated: boolean
  /** The span asked for lies past the end of the file, so the excerpt shows the file's end instead. */
  readonly outOfRange: boolean
}

/** `UNVERIFIED`: no project folder to read, or no recorded commit to measure from. */
export type DiagramFreshness = 'FRESH' | 'DRIFTED' | 'UNVERIFIED'

/** What became of one cited span; only `SHIFTED` is repaired without a session. */
export type LinkDriftKind =
  | { readonly type: 'FRESH' }
  | { readonly type: 'SHIFTED'; readonly startLine: number; readonly endLine: number }
  | { readonly type: 'MODIFIED' }
  | { readonly type: 'SYMBOL_MISSING' }
  | { readonly type: 'OUT_OF_RANGE'; readonly totalLines: number }
  | { readonly type: 'MISSING_FILE' }

/** One cited span that no longer matches the code, at `sheets[sheet].links[key][sourceIndex]`. */
export interface LinkDrift {
  readonly sheet: number
  readonly key: string
  readonly sourceIndex: number
  readonly file: string
  readonly startLine: number | null
  readonly endLine: number | null
  readonly symbol: string | null
  readonly kind: LinkDriftKind
}

export interface DiagramDrift {
  readonly diagramId: DiagramId
  readonly status: DiagramFreshness
  readonly commitHash: string | null
  readonly currentHead: string | null
  /** Every drifted link only shifted, so its lines can be updated without a session. */
  readonly canRelinkLines: boolean
  readonly driftedLinks: readonly LinkDrift[]
}

/** What a gallery card shows of a diagram's drift. */
export interface DiagramDriftSummary {
  readonly diagramId: DiagramId
  readonly status: DiagramFreshness
  readonly driftedCount: number
  readonly canRelinkLines: boolean
}

export interface DiagramStreamEvent {
  readonly diagramId: DiagramId
  readonly diagram: DiagramSummary | null
  readonly deleted: boolean
}

/** What the console sends to store Mermaid it was handed (an import). */
export interface DiagramDraft {
  readonly projectId: ProjectId
  readonly taskId: TaskId | null
  readonly title: string
  readonly question: string
  readonly sheets: readonly { readonly title: string | null; readonly mermaid: string }[]
}
