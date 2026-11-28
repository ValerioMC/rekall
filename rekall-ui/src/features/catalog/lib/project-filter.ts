import { PROJECT_STATUSES, PROJECT_STATUS_LABEL } from '@/features/catalog/model/project-status'
import type { SegmentOption } from '@/components/ui/SegmentedControl.vue'
import type { Project } from '@/features/catalog/model/catalog'
import type { ProjectStatusChoice } from '@/features/catalog/model/project-status'

/** Archived projects are listed only under their own choice, never among All. */
export function matchesStatusChoice(project: Project, choice: ProjectStatusChoice): boolean {
  return choice === 'ALL' ? project.status !== 'ARCHIVED' : project.status === choice
}

/** One option per status, each counting what pressing it would list. */
export function statusOptions(projects: readonly Project[]): SegmentOption<ProjectStatusChoice>[] {
  const choices: ProjectStatusChoice[] = ['ALL', ...PROJECT_STATUSES]
  return choices.map((choice) => ({
    value: choice,
    label: choice === 'ALL' ? 'All' : PROJECT_STATUS_LABEL[choice],
    count: projects.filter((project) => matchesStatusChoice(project, choice)).length
  }))
}
