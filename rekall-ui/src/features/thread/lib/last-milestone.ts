import type { ApprovalEntry, MilestoneEntry, ThreadEntry } from '../model/thread-entry'

/** The newest moment worth reading: a milestone or an approval, never words or tool work. */
export function lastMilestone(entries: readonly ThreadEntry[]): MilestoneEntry | ApprovalEntry | null {
  for (let place = entries.length - 1; place >= 0; place -= 1) {
    const entry = entries[place]!
    if (entry.type === 'milestone' || entry.type === 'approval') return entry
    if (entry.type === 'terminalStretch' && entry.milestones.length > 0) return entry.milestones[entry.milestones.length - 1]!
  }
  return null
}
