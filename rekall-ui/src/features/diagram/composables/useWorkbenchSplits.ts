import { ref, type Ref } from 'vue'

export type WorkbenchSplit = 'article' | 'stage'

const ARTICLE_MIN_PX = 300
const ARTICLE_MAX_SHARE = 0.5
/** The diagram's share of the height until the reader drags the divider; the workbench's layout starts from it. */
export const STAGE_DEFAULT_PERCENT = 58
const STAGE_MIN_PERCENT = 25
const STAGE_MAX_PERCENT = 80
const ARTICLE_KEY_STEP_PX = 24
const STAGE_KEY_STEP_PERCENT = 4

/**
 * The two dividers of the walkthrough workbench: the article's width and the diagram's share of
 * the height above the code. Until one is dragged, the layout's own proportions hold.
 */
export function useWorkbenchSplits(body: Ref<HTMLElement | null>) {
  const articleWidth = ref<number | null>(null)
  const stageShare = ref<number | null>(null)
  const held = ref<WorkbenchSplit | null>(null)

  function clamp(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value))
  }

  function start(split: WorkbenchSplit, event: PointerEvent): void {
    const handle = event.currentTarget as HTMLElement
    handle.setPointerCapture?.(event.pointerId)
    held.value = split
  }

  function move(event: PointerEvent): void {
    const box = body.value?.getBoundingClientRect()
    if (!box || held.value === null) return
    if (held.value === 'article') articleWidth.value = clamp(event.clientX - box.left, ARTICLE_MIN_PX, box.width * ARTICLE_MAX_SHARE)
    else stageShare.value = clamp(((event.clientY - box.top) / box.height) * 100, STAGE_MIN_PERCENT, STAGE_MAX_PERCENT)
  }

  function finish(): void {
    held.value = null
  }

  /** The arrow keys move a focused divider, for a reader without a pointer. */
  function nudge(split: WorkbenchSplit, event: KeyboardEvent): void {
    const box = body.value?.getBoundingClientRect()
    if (!box) return
    const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
    if (direction === undefined) return
    event.preventDefault()
    if (split === 'article') {
      const current = articleWidth.value ?? (body.value?.querySelector<HTMLElement>('[data-pane="article"]')?.offsetWidth ?? ARTICLE_MIN_PX)
      articleWidth.value = clamp(current + direction * ARTICLE_KEY_STEP_PX, ARTICLE_MIN_PX, box.width * ARTICLE_MAX_SHARE)
      return
    }
    stageShare.value = clamp((stageShare.value ?? STAGE_DEFAULT_PERCENT) + direction * STAGE_KEY_STEP_PERCENT, STAGE_MIN_PERCENT, STAGE_MAX_PERCENT)
  }

  return { articleWidth, stageShare, held, start, move, finish, nudge }
}
