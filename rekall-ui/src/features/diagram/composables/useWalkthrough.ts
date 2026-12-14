import { computed, onScopeDispose, ref, watch, type Ref } from 'vue'
import { chapterAt, walkthroughBeats, walkthroughChapters, walkthroughSpotlight } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import { advance, enter, isOnScenario, leave, leaveTo, moveTo, replaceSheet, retreat, startAt, topOf, type WalkStack } from '@/features/diagram/lib/walkthrough/walkthrough-cursor'
import type { SheetDrawing } from '@/features/diagram/lib/sheet-drawing'
import type { DiagramScenario, DiagramSheet, WalkthroughChapter } from '@/features/diagram/model/diagram'

/** A sequence is read as a static diagram or played as a walkthrough. */
export type ViewMode = 'diagram' | 'walkthrough'

/** How long a beat stays on screen while playing: long enough to read its paragraph. */
export const BEAT_MILLISECONDS = 3600

/**
 * Plays the open sequence one beat at a time, grouped under the explanation's chapters. The
 * walkthrough owns which sheet is open while it runs: stepping into a call opens the call's sheet
 * and leaving returns to the caller. A sheet picked by hand starts it again there. A diagram with
 * a scenario opens on it, before the first beat.
 */
export function useWalkthrough(
  sheets: Ref<readonly DiagramSheet[]>,
  sheetIndex: Ref<number>,
  drawing: Ref<SheetDrawing | null>,
  scenario: Ref<DiagramScenario | null>,
  explained: Ref<readonly WalkthroughChapter[]>
) {
  const withScenario = computed(() => scenario.value !== null)
  const stack = ref<WalkStack>(startAt(sheetIndex.value, withScenario.value))
  const playing = ref(false)

  const sheet = computed(() => sheets.value[sheetIndex.value] ?? null)
  const beats = computed(() => {
    const drawn = drawing.value
    return drawn?.drawing === 'sequence' ? walkthroughBeats(drawn.scene, drawn.calls, sheet.value?.walkthrough ?? null) : []
  })
  const position = computed(() => topOf(stack.value).position)
  const beat = computed(() => beats.value[position.value] ?? null)
  const spotlight = computed(() => walkthroughSpotlight(beats.value, position.value))
  const external = computed<ReadonlySet<string>>(() => new Set(sheet.value?.walkthrough?.external ?? []))
  const atEnd = computed(() => stack.value.length === 1 && beats.value.length > 0 && position.value >= beats.value.length - 1)
  const onScenario = computed(() => isOnScenario(stack.value))
  const chapters = computed(() => walkthroughChapters(beats.value, explained.value, sheetIndex.value))
  const chapter = computed(() => chapterAt(chapters.value, position.value))

  watch(sheetIndex, (index) => {
    if (topOf(stack.value).sheetIndex !== index) stack.value = startAt(index, withScenario.value)
  })
  watch(scenario, () => {
    stack.value = startAt(sheetIndex.value, withScenario.value)
  })
  // Leaving a call onward can land one past the caller's last beat; its count is known only once drawn.
  watch(beats, (drawn) => {
    if (drawn.length > 0 && position.value > drawn.length - 1) stack.value = moveTo(stack.value, position.value, drawn.length)
  })

  function apply(next: WalkStack): void {
    stack.value = next
    sheetIndex.value = topOf(next).sheetIndex
  }

  function next(): void {
    if (beats.value.length === 0) return
    const moved = advance(stack.value, beats.value.length)
    if (moved) apply(moved)
    else playing.value = false
  }

  function previous(): void {
    const moved = retreat(stack.value, withScenario.value)
    if (moved) apply(moved)
  }

  function goTo(index: number): void {
    if (beats.value.length > 0 && index >= 0) apply(moveTo(stack.value, index, beats.value.length))
  }

  function stepInto(): void {
    const current = beat.value
    if (current === null || current.opens === null || current.opens >= sheets.value.length) return
    apply(enter(stack.value, current.opens, current.message.text))
  }

  function stepOut(): void {
    apply(leave(stack.value, false))
  }

  /** Reads the same call for another branch: the sheet on top is replaced, the callers stay. */
  function switchSheet(index: number): void {
    if (stack.value.length > 1 && index < sheets.value.length) apply(replaceSheet(stack.value, index))
  }

  function backTo(depth: number): void {
    apply(leaveTo(stack.value, depth))
  }

  function restart(): void {
    apply(startAt(stack.value[0]!.sheetIndex, withScenario.value))
  }

  /** To the first beat of the chapter `delta` runs away; from the scenario, the first chapter is one forward. */
  function jumpChapter(delta: number): void {
    const from = chapter.value < 0 && delta > 0 ? -1 : chapter.value
    const target = chapters.value[Math.max(0, Math.min(chapters.value.length - 1, from + delta))]
    if (target) goTo(target.beats[0]!)
  }

  /** What a key does while the walkthrough is read; null for a key it leaves alone. */
  function keyAction(key: string): (() => void) | null {
    const actions: Record<string, () => void> = {
      ArrowRight: next,
      ArrowLeft: previous,
      ' ': toggle,
      Enter: stepInto,
      Home: restart,
      End: () => goTo(beats.value.length - 1),
      '[': () => jumpChapter(-1),
      ']': () => jumpChapter(1),
      Escape: stack.value.length > 1 ? stepOut : () => (playing.value = false)
    }
    return actions[key] ?? null
  }

  /** Playing from the last beat starts over: there is nothing after it to play. */
  function toggle(): void {
    if (!playing.value && atEnd.value) restart()
    playing.value = !playing.value
  }

  let timer: ReturnType<typeof setTimeout> | null = null
  function cancelTimer(): void {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  watch(
    [playing, stack, beats],
    () => {
      cancelTimer()
      if (playing.value && beats.value.length > 0) timer = setTimeout(next, BEAT_MILLISECONDS)
    },
    { immediate: true }
  )
  onScopeDispose(cancelTimer)

  return {
    stack,
    playing,
    beats,
    position,
    beat,
    spotlight,
    external,
    atEnd,
    onScenario,
    chapters,
    chapter,
    next,
    previous,
    goTo,
    stepInto,
    stepOut,
    backTo,
    switchSheet,
    restart,
    toggle,
    jumpChapter,
    keyAction
  }
}

export type WalkthroughPlayer = ReturnType<typeof useWalkthrough>
