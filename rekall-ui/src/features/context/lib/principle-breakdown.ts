import { compactCount, tokensOf, type ContextSizePart, type PrinciplePiece } from '@/features/context/model/context'
import { reasonWords } from '@/features/context/lib/reason-words'

export interface BarPiece {
  readonly key: string
  readonly loads: boolean
  readonly characters: number
  readonly name: string
  readonly amount: string
  readonly detail: string
}

export interface SetRow {
  readonly key: string
  readonly name: string
  readonly nested: boolean
  readonly loads: boolean
  readonly why: string
  readonly amount: string
  readonly stepTitle: string | null
}

export interface LoadSummary {
  readonly title: string
  readonly detail: string
}

export interface PrincipleBreakdown {
  readonly bar: readonly BarPiece[]
  readonly rows: readonly SetRow[]
  readonly summary: LoadSummary
}

const OWN_NAME = 'Project’s own'
const FRAMEWORKS_NAMED_IN_FULL = 2

function nameOf(piece: PrinciplePiece): string {
  return piece.kind === 'OWN' ? OWN_NAME : piece.name
}

function charactersOf(pieces: readonly PrinciplePiece[]): number {
  return pieces.reduce((sum, piece) => sum + piece.characters, 0)
}

function amountOf(characters: number): string {
  return compactCount(tokensOf(characters))
}

function barPiece(key: string, name: string, characters: number, detail: string): BarPiece {
  return { key, loads: true, characters, name, amount: `${amountOf(characters)} tokens`, detail }
}

function singlePiece(piece: PrinciplePiece): BarPiece {
  return barPiece(piece.kind, nameOf(piece), piece.characters, reasonWords(piece.reason).long)
}

function frameworksPhrase(names: readonly string[]): string {
  if (names.length === 0) return ''
  if (names.length > FRAMEWORKS_NAMED_IN_FULL) return `with ${names.length} frameworks · `
  return `with ${names.join(' and ')} · `
}

function languagePiece(language: string, loaded: readonly PrinciplePiece[]): BarPiece {
  const frameworks = loaded.filter((piece) => piece.kind === 'FRAMEWORK')
  const lead = loaded.find((piece) => piece.kind === 'LANGUAGE') ?? frameworks[0]!
  const detail = frameworksPhrase(frameworks.map((piece) => piece.name)) + reasonWords(lead.reason).long
  return barPiece(`LANGUAGE:${language}`, language, charactersOf(loaded), detail)
}

function languageOf(piece: PrinciplePiece): string | null {
  if (piece.kind === 'LANGUAGE') return piece.name
  return piece.kind === 'FRAMEWORK' ? piece.language : null
}

function languagePieces(loaded: readonly PrinciplePiece[]): BarPiece[] {
  const byLanguage = new Map<string, PrinciplePiece[]>()
  for (const piece of loaded) {
    const language = languageOf(piece)
    if (language !== null) byLanguage.set(language, [...(byLanguage.get(language) ?? []), piece])
  }
  return Array.from(byLanguage, ([language, pieces]) => languagePiece(language, pieces))
}

function unloadedPiece(unloaded: readonly PrinciplePiece[]): BarPiece[] {
  if (unloaded.length === 0) return []
  const characters = charactersOf(unloaded)
  const name = unloaded.length === 1 ? '1 set not loaded' : `${unloaded.length} sets not loaded`
  const detail = unloaded.map(nameOf).join(', ')
  return [{ key: 'UNLOADED', loads: false, characters, name, amount: `${amountOf(characters)} tokens`, detail }]
}

function barOf(pieces: readonly PrinciplePiece[]): BarPiece[] {
  const loaded = pieces.filter((piece) => piece.loads)
  return [
    ...loaded.filter((piece) => piece.kind === 'GENERAL').map(singlePiece),
    ...languagePieces(loaded),
    ...loaded.filter((piece) => piece.kind === 'OWN').map(singlePiece),
    ...unloadedPiece(pieces.filter((piece) => !piece.loads))
  ]
}

function rowOf(piece: PrinciplePiece, languages: ReadonlySet<string>): SetRow {
  const underItsLanguage = piece.language !== null && languages.has(piece.language)
  const fullName = piece.language !== null && !underItsLanguage ? `${piece.language} / ${piece.name}` : nameOf(piece)
  return {
    key: `${piece.kind}:${piece.language ?? ''}:${piece.name}`,
    name: fullName,
    nested: underItsLanguage,
    loads: piece.loads,
    why: reasonWords(piece.reason).short,
    amount: amountOf(piece.characters),
    stepTitle: piece.reason.kind === 'NAMED_BY_STEP' ? piece.reason.title : null
  }
}

function rowsOf(pieces: readonly PrinciplePiece[]): SetRow[] {
  const languages = new Set(pieces.filter((piece) => piece.kind === 'LANGUAGE').map((piece) => piece.name))
  return pieces.map((piece) => rowOf(piece, languages))
}

function summarySuffix(pieces: readonly PrinciplePiece[]): string {
  const reasons = new Set(pieces.map((piece) => piece.reason.kind))
  if (reasons.has('AUTO_COMMIT_OFF')) return ' · auto-commit is off'
  if (reasons.has('NAMED_BY_TASK')) return ' · named by the task'
  if (reasons.has('NOT_NAMED') && !reasons.has('NAMED_BY_STEP')) return ' · no step names one yet'
  return ''
}

function summaryOf(part: ContextSizePart): LoadSummary {
  const loaded = part.pieces.filter((piece) => piece.loads)
  const everything = part.characters + charactersOf(part.pieces.filter((piece) => !piece.loads))
  return {
    title: `${amountOf(part.characters)} of ${amountOf(everything)} tokens load`,
    detail: `${loaded.length} of ${part.pieces.length} sets${summarySuffix(part.pieces)}`
  }
}

export function principleBreakdown(part: ContextSizePart): PrincipleBreakdown {
  return { bar: barOf(part.pieces), rows: rowsOf(part.pieces), summary: summaryOf(part) }
}
