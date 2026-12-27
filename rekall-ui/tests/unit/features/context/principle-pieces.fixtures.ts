import type { ContextSizePart, PieceReason, PrinciplePiece } from '@/features/context/model/context'

export const ALWAYS: PieceReason = { kind: 'ALWAYS' }
export const NOT_NAMED: PieceReason = { kind: 'NOT_NAMED' }

export function namedByStep(number: number, otherSteps = 0): PieceReason {
  return { kind: 'NAMED_BY_STEP', number, title: 'Serve the route', otherSteps }
}

export function piece(over: Partial<PrinciplePiece> = {}): PrinciplePiece {
  const reason = over.reason ?? ALWAYS
  return { name: 'General', language: null, kind: 'GENERAL', characters: 3500, loads: reason.kind !== 'NOT_NAMED', reason, ...over }
}

export function principlesPart(pieces: readonly PrinciplePiece[], characters: number): ContextSizePart {
  return { label: 'Principles', characters, reference: false, pieces }
}

export const narrowedPieces: readonly PrinciplePiece[] = [
  piece(),
  piece({ kind: 'LANGUAGE', name: 'Rust', characters: 7000, reason: namedByStep(3, 2) }),
  piece({ kind: 'FRAMEWORK', name: 'Axum', language: 'Rust', characters: 1750, reason: namedByStep(3) }),
  piece({ kind: 'FRAMEWORK', name: 'Tauri', language: 'Rust', characters: 1750, reason: NOT_NAMED }),
  piece({ kind: 'LANGUAGE', name: 'TypeScript', characters: 3500, reason: NOT_NAMED }),
  piece({ kind: 'OWN', name: '', characters: 7000 })
]
