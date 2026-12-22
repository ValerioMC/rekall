import { defineStore } from 'pinia'
import { ref } from 'vue'
import { isWrapupOf, type PageVisit, type VisitedRoute, type VisitMove } from '@/common/shell/page-visit'
import type { TaskId } from '@/model/branded'

export interface Landing {
  /** The visit the entry landed on was opened by. */
  readonly visit: PageVisit | null
  readonly to: VisitedRoute
  readonly from: VisitedRoute
  /** How far the browser's history moved, or `null` for a new entry. */
  readonly delta: number | null
}

/** The visits from a wrapup to a knowledge page: the one the reader is on, and the one just come back from. */
export const usePageVisitStore = defineStore('pageVisit', () => {
  const arrived = ref<PageVisit | null>(null)
  const returned = ref<PageVisit | null>(null)
  const move = ref<VisitMove | null>(null)

  function moveOf({ visit, to, from, delta }: Landing): VisitMove | null {
    if (delta === null) return visit && isWrapupOf(from, visit.taskId) ? 'forward' : null
    return delta < 0 && arrived.value && isWrapupOf(to, arrived.value.taskId) ? 'back' : null
  }

  function land(landing: Landing): void {
    move.value = moveOf(landing)
    returned.value = move.value === 'back' ? arrived.value : null
    arrived.value = landing.visit
  }

  /** Hands over, once, the visit the reader came back from to the wrapup of that task. */
  function takeReturned(taskId: TaskId): PageVisit | null {
    const visit = returned.value
    if (visit?.taskId !== taskId) return null
    returned.value = null
    return visit
  }

  return { arrived, move, land, takeReturned }
})
