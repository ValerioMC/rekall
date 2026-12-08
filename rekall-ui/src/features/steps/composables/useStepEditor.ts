import { computed, inject, provide, ref, watch, type InjectionKey, type Ref, type WritableComputedRef } from 'vue'
import { useEditorMode } from '@/composables/useEditorMode'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskStepId } from '@/model/branded'

/** Who the open text is written for: the developer reviewing the step (its guide) or the session working it (its detail). */
export type StepAudience = 'developer' | 'session'

/**
 * The one step a checklist has open, and the title, guide and detail being typed into it. Typing is
 * saved 700 ms after it stops; any move away from the step (another step, a state change, the
 * pane closing) writes what is pending first, so nothing typed is lost to a quick click. Text
 * nobody has edited follows a rewording made elsewhere.
 */
export interface StepEditor {
  readonly expandedId: Ref<TaskStepId | null>
  readonly mode: Ref<'write' | 'read'>
  readonly title: Ref<string>
  readonly audience: Ref<StepAudience>
  readonly guide: Ref<string>
  readonly body: Ref<string>
  /** The guide or the detail, as the audience picks. */
  readonly text: WritableComputedRef<string>
  open: (step: TaskStep) => void
  close: () => void
  flush: () => void
  scheduleSave: () => void
}

export interface StepEditorWiring {
  /** The steps the open one is looked up in, to skip a save that changes nothing. */
  steps: () => readonly TaskStep[]
  save: (id: TaskStepId, changes: StepTextChanges) => void
  markUnsaved: () => void
}

export interface StepTextChanges {
  readonly title: string
  readonly guideMarkdown?: string
  readonly bodyMarkdown?: string
}

const KEY: InjectionKey<StepEditor> = Symbol('step-editor')
const SAVE_DELAY_MS = 700

export function provideStepEditor(wiring: StepEditorWiring): StepEditor {
  const expandedId = ref<TaskStepId | null>(null)
  const { mode, openFor } = useEditorMode('read')
  const title = ref('')
  const audience = ref<StepAudience>('session')
  const guide = ref('')
  const body = ref('')
  const text = computed<string>({
    get: () => (audience.value === 'developer' ? guide.value : body.value),
    set: (next) => {
      if (audience.value === 'developer') guide.value = next
      else body.value = next
    }
  })
  let saveTimer: ReturnType<typeof setTimeout> | null = null

  function writePending(): void {
    const id = expandedId.value
    const trimmed = title.value.trim()
    if (!id || !trimmed) return
    const step = wiring.steps().find((candidate) => candidate.id === id)
    if (!step) return
    const guideChanged = (step.guideMarkdown ?? '') !== guide.value
    const bodyChanged = (step.bodyMarkdown ?? '') !== body.value
    if (step.title === trimmed && !guideChanged && !bodyChanged) return
    wiring.save(id, {
      title: trimmed,
      ...(guideChanged ? { guideMarkdown: guide.value } : {}),
      ...(bodyChanged ? { bodyMarkdown: body.value } : {})
    })
  }

  function flush(): void {
    if (!saveTimer) return
    clearTimeout(saveTimer)
    saveTimer = null
    writePending()
  }

  function scheduleSave(): void {
    wiring.markUnsaved()
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      saveTimer = null
      writePending()
    }, SAVE_DELAY_MS)
  }

  /** A step sent back opens on the feedback it waits for; else on its guide when it has one, else on its detail. */
  function audienceFor(step: TaskStep): StepAudience {
    const awaitsFeedback = step.state === 'OPEN' && step.passes.length > 0 && !step.bodyMarkdown?.trim()
    if (awaitsFeedback) return 'session'
    return step.guideMarkdown?.trim() ? 'developer' : 'session'
  }

  /** A text with words opens to read it; one without opens to write it. */
  function open(step: TaskStep): void {
    expandedId.value = step.id
    title.value = step.title
    guide.value = step.guideMarkdown ?? ''
    body.value = step.bodyMarkdown ?? ''
    audience.value = audienceFor(step)
    openFor(text.value)
  }

  function close(): void {
    expandedId.value = null
  }

  /** Edited text is left alone. Whitespace is ignored because the server strips it from what it saves. */
  function followRewording(step: TaskStep, before: TaskStep): void {
    if (step.title !== before.title && title.value.trim() === before.title) title.value = step.title
    if (step.guideMarkdown !== before.guideMarkdown && guide.value.trim() === (before.guideMarkdown ?? '').trim()) guide.value = step.guideMarkdown ?? ''
    if (step.bodyMarkdown !== before.bodyMarkdown && body.value.trim() === (before.bodyMarkdown ?? '').trim()) body.value = step.bodyMarkdown ?? ''
  }

  function switchAudience(next: StepAudience, previous: StepAudience): void {
    if (next !== previous) openFor(text.value)
  }

  watch(
    () => wiring.steps().find((candidate) => candidate.id === expandedId.value),
    (step, before) => {
      if (step && before && step.id === before.id) followRewording(step, before)
    }
  )

  watch(audience, switchAudience)

  const editor: StepEditor = { expandedId, mode, title, audience, guide, body, text, open, close, flush, scheduleSave }
  provide(KEY, editor)
  return editor
}

export function useStepEditor(): StepEditor {
  const editor = inject(KEY)
  if (!editor) throw new Error('useStepEditor() needs a StepsPane above it')
  return editor
}
