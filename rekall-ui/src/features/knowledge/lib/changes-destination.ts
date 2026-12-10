import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import type { ProjectId } from '@/model/branded'

/** Where waiting changes are read: on the project in view or the only one that has any, else on Review · Knowledge. */
export function changesDestination(waiting: readonly ProjectId[], shown: ProjectId | null): string {
  const only = waiting.length === 1 ? waiting[0] : undefined
  const target = shown && waiting.includes(shown) ? shown : only
  return target ? knowledgePath(target, { view: 'changes', changeId: null }) : '/review/knowledge'
}
