import type { CommitReference } from '@/features/commits/model/commitReference'
import type { Decision } from '@/features/decisions/model/decision'
import type { TaskDeviation } from '@/features/deviations/model/deviation'
import type { Timeline } from '@/features/chat/model/timeline'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { WrapupVersion } from '@/features/wrapup/model/wrapup-version'
import type { TerminalId } from '@/model/branded'
import type { DividerEntry, MilestoneEntry, TerminalStretchEntry, ThreadEntry } from '../model/thread-entry'
import { chatEntries } from './chat-entries'
import { milestonesOf } from './milestones'
import { sessionWindows, windowAt, type SessionWindow } from './session-windows'

export interface ThreadSources {
  readonly steps: readonly TaskStep[]
  readonly commits: readonly CommitReference[]
  readonly decisions: readonly Decision[]
  readonly deviations: readonly TaskDeviation[]
  readonly wrapup: readonly WrapupVersion[]
  /** The task's sessions, live and ended, as the console lists them. */
  readonly sessions: readonly Terminal[]
  /** The timeline of the chat session the console follows, or null when none is. */
  readonly chatTimeline: Timeline | null
  readonly chatSessionId: TerminalId | null
}

const TERMINAL_LINE = 'Rekall keeps this stretch’s milestones, not the conversation.'

const KIND_RANK: Readonly<Record<ThreadEntry['type'], number>> = {
  divider: 0,
  milestone: 1,
  terminalStretch: 1,
  approval: 2,
  words: 3,
  actions: 3
}

/** The one conversation of a task, oldest first: Rekall's own records plus the words of the followed chat. */
export function buildThread(sources: ThreadSources): readonly ThreadEntry[] {
  const steps = [...sources.steps].sort((a, b) => a.position - b.position)
  const windows = sessionWindows(steps, sources.sessions)
  const milestones = milestonesOf({ ...sources, steps })
  const entries: ThreadEntry[] = [
    ...windows.flatMap(dividerOf),
    ...milestonesOutsideTerminals(milestones, windows),
    ...terminalStretches(milestones, windows),
    ...followedChat(sources, milestones)
  ]
  return sortByTime(entries)
}

function dividerOf(window: SessionWindow): DividerEntry[] {
  if (window.startsAtMs === null || window.openedAt === null) return []
  return [
    {
      type: 'divider',
      key: `divider-${window.openerKey}`,
      at: window.openedAt,
      ordinal: window.ordinal,
      provider: window.provider,
      kind: window.kind,
      stepNumber: window.openerStepNumber
    }
  ]
}

function windowOf(milestone: MilestoneEntry, windows: readonly SessionWindow[]): SessionWindow | null {
  return windowAt(windows, Date.parse(milestone.at))
}

function inTerminal(milestone: MilestoneEntry, windows: readonly SessionWindow[]): boolean {
  return windowOf(milestone, windows)?.kind === 'TERMINAL'
}

function milestonesOutsideTerminals(milestones: readonly MilestoneEntry[], windows: readonly SessionWindow[]): MilestoneEntry[] {
  return milestones.filter((milestone) => !inTerminal(milestone, windows))
}

function terminalStretches(milestones: readonly MilestoneEntry[], windows: readonly SessionWindow[]): TerminalStretchEntry[] {
  return windows
    .filter((window) => window.kind === 'TERMINAL')
    .flatMap((window) => {
      const inside = sortByTime(milestones.filter((milestone) => windowOf(milestone, windows) === window)) as MilestoneEntry[]
      if (inside.length === 0) return []
      return [{ type: 'terminalStretch', key: `terminal-stretch-${window.openerKey}`, at: inside[0]!.at, milestones: inside, line: TERMINAL_LINE } as const]
    })
}

function followedChat(sources: ThreadSources, milestones: readonly MilestoneEntry[]): ThreadEntry[] {
  const session = sources.sessions.find((candidate) => candidate.id === sources.chatSessionId)
  if (!session || !sources.chatTimeline) return []
  const newest = Math.max(0, ...milestones.map((milestone) => Date.parse(milestone.at)).filter(Number.isFinite))
  return chatEntries(sources.chatTimeline, session, newest)
}

function sortByTime<Entry extends ThreadEntry>(entries: readonly Entry[]): Entry[] {
  return entries
    .map((entry, place) => ({ entry, place, ms: timeOf(entry) }))
    .sort((a, b) => a.ms - b.ms || KIND_RANK[a.entry.type] - KIND_RANK[b.entry.type] || a.place - b.place)
    .map(({ entry }) => entry)
}

function timeOf(entry: ThreadEntry): number {
  const ms = Date.parse(entry.at)
  return Number.isFinite(ms) ? ms : 0
}
