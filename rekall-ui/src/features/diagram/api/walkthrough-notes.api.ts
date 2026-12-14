import { apiClient, request } from '../../../api/client'
import { WalkthroughNoteListSchema, WalkthroughNoteSchema } from './schemas/walkthrough-note.schema'
import type { WalkthroughNote } from '@/features/diagram/model/walkthrough-note'
import type { DiagramId, WalkthroughNoteId } from '@/model/branded'

function notesPath(diagramId: DiagramId): string {
  return `/api/diagrams/${diagramId}/notes`
}

export async function fetchWalkthroughNotes(diagramId: DiagramId): Promise<WalkthroughNote[]> {
  return request(async () => WalkthroughNoteListSchema.parse(await apiClient(notesPath(diagramId))))
}

/** Pins a note on step `step`, written `#n` or `s#n`. */
export async function addWalkthroughNote(diagramId: DiagramId, step: string, body: string): Promise<WalkthroughNote> {
  return request(async () => WalkthroughNoteSchema.parse(await apiClient(notesPath(diagramId), { method: 'POST', body: { step, body } })))
}

export async function editWalkthroughNote(diagramId: DiagramId, noteId: WalkthroughNoteId, body: string): Promise<WalkthroughNote> {
  return request(async () => WalkthroughNoteSchema.parse(await apiClient(`${notesPath(diagramId)}/${noteId}`, { method: 'PUT', body: { body } })))
}

export async function removeWalkthroughNote(diagramId: DiagramId, noteId: WalkthroughNoteId): Promise<void> {
  await request(() => apiClient(`${notesPath(diagramId)}/${noteId}`, { method: 'DELETE' }))
}
