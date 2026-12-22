import type { Ref } from 'vue'
import { useRouter } from 'vue-router'
import { motionIsReduced } from '@/common/config/motion'
import { PAGE_CHIP_CLASS, pageTitleKey } from '@/common/markdown/page-reference'
import { visitState } from '@/common/shell/page-visit'
import { usePageVisitStore } from '@/stores/pageVisit.store'
import type { TaskId } from '@/model/branded'

const MARK_CLASS = 'rk-page-ref-mark'

/** Leaves a wrapup for the page one of its links names, and on the way back restores the scroll and marks that link. */
export function useWrapupVisit(scroller: Ref<HTMLElement | null>, taskId: () => TaskId | undefined) {
  const router = useRouter()
  const visits = usePageVisitStore()

  function links(): HTMLElement[] {
    return [...(scroller.value?.querySelectorAll<HTMLElement>(`.${PAGE_CHIP_CLASS}`) ?? [])]
  }

  function visit(address: string, page: string, link: HTMLElement): void {
    const id = taskId()
    if (!id) return
    const state = visitState({ taskId: id, page, linkIndex: links().indexOf(link), scrollTop: scroller.value?.scrollTop ?? 0 })
    void router.push({ path: address, state })
  }

  function settleReturn(): void {
    const id = taskId()
    const returned = id ? visits.takeReturned(id) : null
    if (!returned || !scroller.value) return
    scroller.value.scrollTop = returned.scrollTop
    const link = links()[returned.linkIndex]
    if (link && pageTitleKey(link.dataset['page'] ?? '') === pageTitleKey(returned.page)) showReturnedTo(link)
  }

  return { visit, settleReturn }
}

function showReturnedTo(link: HTMLElement): void {
  link.focus({ preventScroll: true })
  link.scrollIntoView?.({ block: 'nearest' })
  if (motionIsReduced()) return
  const mark = document.createElement('span')
  mark.className = MARK_CLASS
  mark.setAttribute('aria-hidden', 'true')
  mark.addEventListener('animationend', () => mark.remove())
  link.append(mark)
}
