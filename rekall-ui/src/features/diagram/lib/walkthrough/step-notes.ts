import { messageKey } from '../scene/sequence-scene'
import type { WalkthroughBeat } from './walkthrough-beats'
import type { WalkthroughNote } from '@/features/diagram/model/walkthrough-note'

/** A step as notes and questions name it: `#n` on sheet 0, `s#n` on sheet s. */
export function stepOf(sheet: number, message: string): string {
  return sheet === 0 ? message : `${sheet}${message}`
}

/** The notes on `beat` of sheet `sheet`, those on the reply folded into it included. */
export function notesAtBeat(notes: readonly WalkthroughNote[], sheet: number, beat: WalkthroughBeat): WalkthroughNote[] {
  const keys = beat.foldedReply === null ? [beat.key] : [beat.key, messageKey(beat.foldedReply)]
  return notes.filter((note) => note.sheet === sheet && keys.includes(note.message))
}

/**
 * The notes of sheet `sheet` on a step it no longer plays, kept so a rewrite loses nothing; sheet 0
 * also takes those on a sheet the diagram no longer has.
 */
export function strandedNotes(notes: readonly WalkthroughNote[], sheet: number, beats: readonly WalkthroughBeat[], sheetCount: number): WalkthroughNote[] {
  const placed = new Set(beats.flatMap((beat) => notesAtBeat(notes, sheet, beat)).map((note) => note.id))
  return notes.filter((note) => (note.sheet === sheet && !placed.has(note.id)) || (sheet === 0 && note.sheet >= sheetCount))
}
