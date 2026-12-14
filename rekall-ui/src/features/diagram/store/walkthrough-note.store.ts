import { defineStore } from 'pinia'
import { ref } from 'vue'
import { addWalkthroughNote, editWalkthroughNote, fetchWalkthroughNotes, removeWalkthroughNote } from '@/features/diagram/api/walkthrough-notes.api'
import { launchChoices } from '@/common/config/session-launch'
import { stepOf } from '@/features/diagram/lib/walkthrough/step-notes'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { Diagram } from '@/features/diagram/model/diagram'
import type { WalkthroughNote } from '@/features/diagram/model/walkthrough-note'
import type { DiagramId } from '@/model/branded'

/** A question sent to a session about one step, shown under it until the answer arrives. */
export interface AskedQuestion {
  readonly step: string
  readonly question: string
}

/**
 * The notes on the steps of each walkthrough read so far, and the questions still waiting for an
 * answer. A diagram's notes are read when it opens and again when the stream says they changed.
 */
export const useWalkthroughNoteStore = defineStore('walkthroughNote', () => {
  const byDiagram = ref<Readonly<Record<string, readonly WalkthroughNote[]>>>({})
  const asking = ref<Readonly<Record<string, readonly AskedQuestion[]>>>({})

  function notesOf(diagramId: DiagramId): readonly WalkthroughNote[] {
    return byDiagram.value[diagramId] ?? []
  }

  function askedOn(diagramId: DiagramId): readonly AskedQuestion[] {
    return asking.value[diagramId] ?? []
  }

  async function load(diagramId: DiagramId): Promise<void> {
    const notes = await fetchWalkthroughNotes(diagramId)
    byDiagram.value = { ...byDiagram.value, [diagramId]: notes }
    asking.value = { ...asking.value, [diagramId]: askedOn(diagramId).filter((asked) => !answered(notes, asked)) }
  }

  /** Reads the notes again after a stream event, only for a diagram already read. */
  async function refresh(diagramId: DiagramId): Promise<void> {
    if (diagramId in byDiagram.value) await load(diagramId)
  }

  async function pin(diagramId: DiagramId, step: string, body: string): Promise<void> {
    const added = await addWalkthroughNote(diagramId, step, body)
    byDiagram.value = { ...byDiagram.value, [diagramId]: [...notesOf(diagramId), added] }
  }

  async function edit(note: WalkthroughNote, body: string): Promise<void> {
    const saved = await editWalkthroughNote(note.diagramId, note.id, body)
    byDiagram.value = { ...byDiagram.value, [note.diagramId]: notesOf(note.diagramId).map((each) => (each.id === saved.id ? saved : each)) }
  }

  async function remove(note: WalkthroughNote): Promise<void> {
    await removeWalkthroughNote(note.diagramId, note.id)
    byDiagram.value = { ...byDiagram.value, [note.diagramId]: notesOf(note.diagramId).filter((each) => each.id !== note.id) }
  }

  /**
   * Opens a session on `/rk <anchors> ask diagram:<id> at:<step> "<question>"`, on the diagram's task
   * when it has one, else on its project. The answer comes back through the event stream.
   */
  async function ask(diagram: Diagram, step: string, question: string): Promise<void> {
    const terminals = useTerminalStore()
    const launch = { ...launchChoices(), mode: 'ASK_STEP' as const, diagramId: diagram.id, walkthroughStep: step, request: question }
    if (diagram.taskId) await terminals.openForTask(diagram.taskId, launch)
    else await terminals.openForProject(diagram.projectId, launch)
    asking.value = { ...asking.value, [diagram.id]: [...askedOn(diagram.id), { step, question }] }
  }

  return { notesOf, askedOn, load, refresh, pin, edit, remove, ask }
})

function answered(notes: readonly WalkthroughNote[], asked: AskedQuestion): boolean {
  return notes.some((note) => note.author === 'SESSION' && note.question === asked.question && stepOf(note.sheet, note.message) === asked.step)
}
