import { formatDuration } from '@/common/format/duration'
import { formatTokens } from '@/common/format/token-count'
import { isWithin, type PeriodRange } from '@/features/time/lib/period'
import type { Figure } from '@/components/ui/FigureStrip.vue'
import type { Task } from '@/features/catalog/model/catalog'
import type { ProjectFigures } from '@/features/catalog/model/project-figures'
import type { TimeEntry } from '@/features/time/model/time-entry'
import type { ProjectId } from '@/model/branded'

/** The seconds tracked on each project by the entries that started inside the range; a running one counts up to now. */
export function trackedSecondsByProject(
  entries: readonly TimeEntry[],
  tasks: readonly Task[],
  range: PeriodRange,
  nowMs: number
): ReadonlyMap<ProjectId, number> {
  const projectOfTask = new Map(tasks.map((task) => [task.id, task.projectId]))
  const seconds = new Map<ProjectId, number>()
  for (const entry of entries) {
    const projectId = projectOfTask.get(entry.taskId)
    if (!projectId || !isWithin(range, new Date(entry.startedAt))) continue
    const end = entry.stoppedAt ? Date.parse(entry.stoppedAt) : nowMs
    seconds.set(projectId, (seconds.get(projectId) ?? 0) + Math.max(0, end - Date.parse(entry.startedAt)) / 1000)
  }
  return seconds
}

export function reviewingOf(figures: readonly ProjectFigures[]): number {
  return sumOf(figures, (one) => one.reviewing)
}

/** The strip over a pane of projects: what waits, what moves, what is left, and what it took. */
export function workStrip(figures: readonly ProjectFigures[]): Figure[] {
  const reviewing = reviewingOf(figures)
  const active = sumOf(figures, (one) => one.composition.active)
  return [
    { label: 'To review', value: String(reviewing), ...(reviewing > 0 ? { tone: 'review' as const } : {}) },
    { label: 'In progress', value: String(active), ...(active > 0 ? { tone: 'running' as const } : {}) },
    { label: 'Open', value: String(sumOf(figures, (one) => one.composition.todo)) },
    { label: 'Done', value: String(sumOf(figures, (one) => one.composition.filed)) },
    { label: 'Tracked this week', value: formatDuration(sumOf(figures, (one) => one.weekSeconds)) },
    { label: 'Tokens', value: formatTokens(sumOf(figures, (one) => one.tokens)) }
  ]
}

function sumOf(figures: readonly ProjectFigures[], read: (one: ProjectFigures) => number): number {
  return figures.reduce((total, one) => total + read(one), 0)
}
