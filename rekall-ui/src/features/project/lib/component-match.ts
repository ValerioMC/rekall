import type { ProjectComponent } from '@/features/project/model/project-component'

/** Whether a component's name, folder or summary holds the query, ignoring case. A blank query matches all. */
export function componentMatches(component: ProjectComponent, query: string): boolean {
  const wanted = query.trim().toLowerCase()
  if (wanted === '') return true
  return [component.name, component.folder, component.summary].some((text) => text.toLowerCase().includes(wanted))
}
