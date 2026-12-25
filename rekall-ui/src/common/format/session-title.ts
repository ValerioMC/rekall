import type { Terminal } from '@/features/claude/model/terminal'

/** What a session is listed as: its task, or what it does for a project alone. */
export function sessionTitle(terminal: Pick<Terminal, 'taskTitle' | 'projectLabel' | 'mode'>): string {
  return terminal.taskTitle ?? projectWorkTitle(terminal.mode, terminal.projectLabel)
}

/** The task a session runs on, or its project when it runs on none. */
export function sessionSubject(terminal: Pick<Terminal, 'taskTitle' | 'projectLabel'>): string {
  return terminal.taskTitle ?? `Project ${terminal.projectLabel}`
}

function projectWorkTitle(mode: Terminal['mode'], projectLabel: string): string {
  switch (mode) {
    case 'INVENTORY':
      return `Inventory of ${projectLabel}`
    case 'ASSESS':
    case 'ASSESS_ALL':
      return `Assessment of ${projectLabel}`
    case 'AUTOCONFIGURE':
      return `Autoconfigure ${projectLabel}`
    case 'CONSOLIDATE':
      return `Restructure ${projectLabel}`
    case 'BLUEPRINT':
      return `Blueprint of ${projectLabel}`
    case 'SCAN_COMPONENTS':
      return `Scan components of ${projectLabel}`
    case 'HARVEST':
      return `Scan tasks of ${projectLabel}`
    case 'DISCUSS_PAGE':
      return `Page discussion in ${projectLabel}`
    case 'DISCUSS_KNOWLEDGE':
      return `Knowledge discussion in ${projectLabel}`
    case 'DISCUSS_PRINCIPLE':
      return `Principle discussion in ${projectLabel}`
    default:
      return `Diagram for ${projectLabel}`
  }
}
