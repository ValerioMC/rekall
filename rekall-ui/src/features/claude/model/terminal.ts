import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { ConnectionKind } from '@/features/connection/model/connection'
import type { ConnectionId, KnowledgeChangeId, ProjectId, ProjectSectionId, TaskId, TerminalId } from '@/model/branded'

/**
 * What a terminal is opened to do: `WORK` types `/rk <anchor>`, `PLAN` types `/rk <anchor> plan`,
 * `REPLAN` types `/rk <anchor> replan`, `REVISE` types `/rk <anchor> revise`, `REFINE` types `/rk <anchor> refine`, `DISCUSS` types `/rk <anchor> discuss`, `REWRITE_FIX` and `REWRITE_RESTRUCTURE` type `/rk <anchor> rewrite fix` and `... rewrite restructure`, `GENERATE` types `/rk <anchor> generate "<request>"`,
 * `INVENTORY` types `/rk <anchor> inventory`, `ASSESS` types `/rk <anchor> assess advisory:<id>`,
 * `ASSESS_ALL` types `/rk <anchor> assess` to judge every advisory not assessed yet, `AUTOCONFIGURE`
 * types `/rk <anchor> autoconfigure` to learn how the project takes a contribution, `CONSOLIDATE` types
 * `/rk <anchor> consolidate` to propose how to restructure what the project already says, `BLUEPRINT` types `/rk <anchor> blueprint`
 * to propose the project's blueprint, `ENRICH` types `/rk <anchor> enrich` (or
 * `/rk <anchor> step:<n> enrich`) to propose what the task adds to the knowledge base, `HARVEST` types
 * `/rk <anchor> harvest` to build it from the project's executed tasks, `SCAN_COMPONENTS` types `/rk <anchor> components` to record its parts, `MERGE` types
 * `/rk <anchor> merge` to resolve the conflicts of an accepted task's branch, `DISCUSS_PAGE` types `/rk <anchor> discuss page:<id>` or `... discuss change:<id>` to talk over a knowledge page or a waiting proposal,
 * `DISCUSS_KNOWLEDGE` types `/rk <anchor> discuss knowledge` to talk over the project's whole knowledge base.
 */
export type TerminalMode = 'WORK' | 'PLAN' | 'REPLAN' | 'REVISE' | 'REFINE' | 'DISCUSS' | 'REWRITE_FIX' | 'REWRITE_RESTRUCTURE' | 'GENERATE' | 'EXPLAIN' | 'RECONCILE_DIAGRAM' | 'ASK_STEP' | 'INVENTORY' | 'ASSESS' | 'ASSESS_ALL' | 'AUTOCONFIGURE' | 'CONSOLIDATE' | 'BLUEPRINT' | 'SCAN_COMPONENTS' | 'MERGE' | 'ENRICH' | 'HARVEST' | 'DISCUSS_PAGE' | 'DISCUSS_KNOWLEDGE' | 'DISCUSS_PRINCIPLE'

/**
 * A terminal that acts on a task's plan or thread: a plan the session shapes as a checklist or a flow, a replan that swaps the task's draft and open steps for a new plan, or a revise
 * that evaluates the pending entries of its thread, a refine that goes through the task with
 * the person and records its decisions, or a discussion the person leads about the work still to do.
 */
export type PlanMode = Extract<TerminalMode, 'PLAN' | 'REPLAN' | 'REVISE' | 'REFINE' | 'DISCUSS'>

/** How a rewrite treats the description: `FIX` corrects the wording, `RESTRUCTURE` lays it out under standard headings. */
export type RewriteStyle = 'FIX' | 'RESTRUCTURE'

/** A terminal that rewrites a task's description and stores it with `rekall_description`. */
export type RewriteMode = Extract<TerminalMode, `REWRITE_${RewriteStyle}`>

/** The knowledge page, by its section ID, or the waiting proposal, by its change ID, a `DISCUSS_PAGE` session talks over. */
export type PageDiscussionTarget =
  | { readonly kind: 'page'; readonly id: ProjectSectionId }
  | { readonly kind: 'change'; readonly id: KnowledgeChangeId }

export interface PrinciplePlace {
  readonly language?: string
  readonly framework?: string
  readonly topic?: string
}

export interface PrincipleSeed extends PrinciplePlace {
  readonly idea?: string
}

/** What a terminal is opened on: a task, or a project alone, which draws a diagram, inventories, assesses, autoconfigures, restructures, scans its components or reads its tasks into the knowledge base. */
export type TerminalTarget = { readonly taskId: TaskId } | { readonly projectId: ProjectId }

/** How a session runs `claude`: the interactive TUI in a PTY, or headless over stream-json with its own window. */
export type SessionKind = 'TERMINAL' | 'CHAT'

/** What a chat session is doing, as the server announces it; ended is final. */
export type ChatSessionState = 'working' | 'waiting' | 'idle' | 'ended'

/**
 * A live in-app session: a real PTY running the interactive `claude` TUI, or a chat session
 * running it headless. Not persisted. The task fields are null on one opened on a project alone.
 */
export interface Terminal {
  readonly id: TerminalId
  readonly projectId: ProjectId
  readonly taskId: TaskId | null
  readonly anchors: string
  readonly workingDir: string
  readonly projectLabel: string
  readonly taskCode: string | null
  readonly taskTitle: string | null
  readonly mode: TerminalMode
  /** What a `DISCUSS_PAGE` session is about; absent in every other mode. */
  readonly discussion?: PageDiscussionTarget
  readonly principle?: PrincipleSeed
  readonly provider: SessionProvider
  readonly skipPermissions: boolean
  readonly model: string | null
  readonly effort: string | null
  readonly kind: SessionKind
  readonly live: boolean
  /** A chat session stopped on a permission prompt nobody has answered; always false for a terminal. */
  readonly awaitingPermission: boolean
  /** A live session that was given the task's steps; the mode it opened in is not enough, since work can be typed into it later. */
  readonly worksSteps: boolean
  /** What a chat session is doing; null for a terminal and until the server first announces it. */
  readonly chatState: ChatSessionState | null
  readonly startedAt: string
  readonly lastActivityAt: string
  /** What the terminal's project reaches outside Rekall; never a credential. */
  readonly connections: readonly TerminalConnection[]
}

/** A connection a terminal's helpers can reach, or cannot when no credential is stored. */
export interface TerminalConnection {
  readonly connectionId: ConnectionId
  readonly label: string
  readonly kind: ConnectionKind
  readonly credentialSet: boolean
}

/** The `{"type":"ended",...}` frame the socket sends once the PTY process exits. */
export interface TerminalEndedFrame {
  readonly type: 'ended'
  readonly exitCode: number
  readonly detail: string
}
