import { computed } from 'vue'
import { useNow } from '@/composables/useNow'
import { taskRows } from '@/features/task/lib/task-rows'
import { projectComposition, reviewWaiting } from '@/features/catalog/lib/project-composition'
import { trackedSecondsByProject } from '@/features/catalog/lib/project-figures'
import { periodRange } from '@/features/time/lib/period'
import { useConsoleStore } from '@/stores/console.store'
import { useTokenUsageStore } from '@/features/tokens/store/tokenUsage.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { ProjectFigures } from '@/features/catalog/model/project-figures'
import type { TaskRow } from '@/features/task/model/task-row'
import type { ProjectId } from '@/model/branded'

export interface ProjectWork {
  rowsOf(projectId: ProjectId): readonly TaskRow[]
  figuresOf(projects: readonly Project[]): ProjectFigures[]
}

/** What each project's tasks look like, what was tracked on it this week and what it cost, for the screens that list projects. */
export function useProjectWork(): ProjectWork {
  const store = useConsoleStore()
  const tokenUsage = useTokenUsageStore()
  const now = useNow(60_000)

  const rowsByProject = computed(() => {
    const byProject = new Map<ProjectId, TaskRow[]>()
    for (const row of taskRows(store.tasks, store.steps, () => 0)) {
      const list = byProject.get(row.task.projectId)
      if (list) list.push(row)
      else byProject.set(row.task.projectId, [row])
    }
    return byProject
  })
  const weekSeconds = computed(() =>
    trackedSecondsByProject(store.timeEntries, store.tasks, periodRange('week', new Date(now.value)), now.value)
  )

  function rowsOf(projectId: ProjectId): readonly TaskRow[] {
    return rowsByProject.value.get(projectId) ?? []
  }

  function figuresFor(project: Project): ProjectFigures {
    const rows = rowsOf(project.id)
    return {
      project,
      composition: projectComposition(rows),
      reviewing: reviewWaiting(rows),
      sessionAtWork: rows.some((row) => row.running),
      weekSeconds: weekSeconds.value.get(project.id) ?? 0,
      tokens: tokenUsage.ofProject(project.id, store.tasks).generated
    }
  }

  return { rowsOf, figuresOf: (projects) => projects.map(figuresFor) }
}
