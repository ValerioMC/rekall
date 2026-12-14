import { computed, inject, onScopeDispose, provide, watch, type ComputedRef, type InjectionKey } from 'vue'
import { subscribeToFrame } from '@/common/stream/consoleEventStream'
import { WalkthroughNoteStreamEventSchema } from '@/features/diagram/api/schemas/walkthrough-note.schema'
import { useWalkthroughNoteStore, type AskedQuestion } from '@/features/diagram/store/walkthrough-note.store'
import { useToastStore } from '@/stores/toast.store'
import type { Diagram } from '@/features/diagram/model/diagram'
import type { WalkthroughNote } from '@/features/diagram/model/walkthrough-note'

/** The walkthrough being read, its notes and the questions waiting on its steps, for every paragraph under it. */
export interface StepNotes {
  readonly diagram: ComputedRef<Diagram>
  readonly sheetIndex: ComputedRef<number>
  readonly notes: ComputedRef<readonly WalkthroughNote[]>
  readonly asked: ComputedRef<readonly AskedQuestion[]>
}

const STEP_NOTES: InjectionKey<StepNotes> = Symbol('step-notes')

/** Reads the open diagram's notes, reads them again when the stream says they changed, and hands them to the paragraphs. */
export function provideStepNotes(diagram: () => Diagram, sheetIndex: () => number): StepNotes {
  const store = useWalkthroughNoteStore()
  const toasts = useToastStore()
  const place: StepNotes = {
    diagram: computed(diagram),
    sheetIndex: computed(sheetIndex),
    notes: computed(() => store.notesOf(diagram().id)),
    asked: computed(() => store.askedOn(diagram().id))
  }
  watch(() => diagram().id, (id) => store.load(id).catch(toasts.notifyError), { immediate: true })
  followNoteFrames(store.refresh)
  provide(STEP_NOTES, place)
  return place
}

export function injectStepNotes(): StepNotes | null {
  return inject(STEP_NOTES, null)
}

function followNoteFrames(refresh: (diagramId: Diagram['id']) => Promise<void>): void {
  const toasts = useToastStore()
  const unsubscribe = subscribeToFrame('walkthroughNote', (event) => {
    let payload: unknown
    try {
      payload = JSON.parse((event as MessageEvent<string>).data)
    } catch {
      return
    }
    const parsed = WalkthroughNoteStreamEventSchema.safeParse(payload)
    if (parsed.success) refresh(parsed.data.diagramId).catch(toasts.notifyError)
  })
  onScopeDispose(unsubscribe)
}
