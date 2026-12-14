import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { sessionTitle } from '@/common/format/session-title'
import type { ApprovalEntry, MilestoneEntry } from '../model/thread-entry'
import { milestoneHeadline } from './milestone-words'
import type { StatusAction, StatusState, TaskStatus } from './status-of-task'

const STATE_WORD: Readonly<Record<StatusState, string>> = {
  working: 'Working',
  waiting: 'Waiting for you',
  review: 'Waiting for your review',
  stuck: 'Stuck',
  idle: 'Idle',
  ended: 'Session ended'
}

const SHORT_STATE_WORD: Readonly<Record<StatusState, string>> = {
  working: 'Working',
  waiting: 'Approve',
  review: 'Review',
  stuck: 'Stuck',
  idle: 'Idle',
  ended: 'Ended'
}

const ACTION_WORD: Readonly<Record<StatusAction, string>> = { approve: 'Approve', review: 'Review' }

export function stateWord(status: TaskStatus): string {
  return STATE_WORD[status.state]
}

export function shortStateWord(status: TaskStatus): string {
  return SHORT_STATE_WORD[status.state]
}

/** "3/5": the step the session is on, for the dock row; null on work with no checklist. */
export function countWord(status: TaskStatus): string | null {
  if (!status.place?.stepNumber) return null
  return `${status.place.stepNumber}/${status.place.total}`
}

/** What a dock piece is called to assistive tech and in its tooltip: the task, the state in full and the step. */
export function segmentLabel(status: TaskStatus): string {
  const step = status.place?.stepNumber ? `, step ${status.place.stepNumber} of ${status.place.total}` : ''
  return `${status.code}: ${stateWord(status)}${step}`
}

export function actionWord(action: StatusAction): string {
  return ACTION_WORD[action]
}

/** "Step 5 of 6", or null on work with no checklist or a status whose state word names the step. */
export function placeWord(status: TaskStatus): string | null {
  if (!status.place?.stepNumber || status.state === 'review') return null
  return `Step ${status.place.stepNumber} of ${status.place.total}`
}

/** The line under the state: the newest milestone, or what the state itself says; never a tool call. */
export function lastLine(status: TaskStatus, milestone: MilestoneEntry | ApprovalEntry | null, now: number): string {
  if (status.state === 'waiting' && milestone?.type === 'approval') return approvalLine(milestone)
  if (status.state === 'stuck') return `No output for ${minutesSince(status.session.lastActivityAt, now)} minutes`
  if (status.renewedFrom && status.place?.stepNumber) return renewalLine(status)
  if (milestone?.type === 'milestone') return milestoneLine(milestone)
  if (status.state === 'ended') return 'The session stopped'
  return status.taskId === null ? sessionTitle(status.session) : status.session.taskTitle ?? ''
}

function approvalLine(entry: ApprovalEntry): string {
  return entry.command ? `${entry.request}: ${entry.command}` : entry.request
}

function renewalLine(status: TaskStatus): string {
  const provider = SESSION_PROVIDER_LABEL[status.session.provider]
  return `Session opened on ${provider}, step ${status.place?.stepNumber}, after ${SESSION_PROVIDER_LABEL[status.renewedFrom!]}`
}

function milestoneLine(entry: MilestoneEntry): string {
  if (entry.kind === 'stepClaimed') return entry.detail ?? milestoneHeadline(entry)
  return entry.title ? `${milestoneHeadline(entry)}: ${entry.title}` : milestoneHeadline(entry)
}

function minutesSince(iso: string, now: number): number {
  return Math.max(1, Math.round((now - Date.parse(iso)) / 60_000))
}
