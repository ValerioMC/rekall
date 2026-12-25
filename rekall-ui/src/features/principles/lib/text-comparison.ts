import { diffLines, diffSequences, type DiffHunk } from '@/common/diff/revision-diff'

export interface TextRun {
  readonly text: string
  readonly code: boolean
  readonly marked: boolean
}

export interface TextComparison {
  readonly here: readonly TextRun[]
  readonly file: readonly TextRun[]
}

interface Piece {
  readonly text: string
  readonly code: boolean
}

const LARGEST_WORD_COMPARISON = 2_000_000
const FENCED = /```[^\n]*\n([\s\S]*?)\n?```/g
const PROSE_PIECES = /`[^`\n]+`|[\p{L}\p{N}_]+|\s+|[^\s]/gu
const CODE_PIECES = /[\p{L}\p{N}_]+|\s+|[^\s]/gu

export function compareTexts(here: string, file: string): TextComparison {
  const left = piecesOf(here)
  const right = piecesOf(file)
  const hunks =
    left.length * right.length <= LARGEST_WORD_COMPARISON
      ? diffSequences(left.map(keyOf), right.map(keyOf))
      : null
  if (hunks === null) return compareLines(here, file)
  return { here: runsOf(left, hunks, 'removed'), file: runsOf(right, hunks, 'added') }
}

function compareLines(here: string, file: string): TextComparison {
  const hunks = diffLines(here, file)
  const side = (own: DiffHunk['kind']): TextRun[] =>
    hunks
      .filter((hunk) => hunk.kind === 'same' || hunk.kind === own)
      .map((hunk) => ({ text: `${hunk.lines.join('\n')}\n`, code: false, marked: hunk.kind === own }))
  return { here: side('removed'), file: side('added') }
}

function piecesOf(markdown: string): Piece[] {
  const pieces: Piece[] = []
  let read = 0
  for (const fence of markdown.matchAll(FENCED)) {
    pieces.push(...prosePieces(markdown.slice(read, fence.index)))
    pieces.push(...(fence[1]?.match(CODE_PIECES) ?? []).map((text) => ({ text, code: true })))
    read = fence.index + fence[0].length
  }
  return [...pieces, ...prosePieces(markdown.slice(read))]
}

function prosePieces(prose: string): Piece[] {
  return (prose.match(PROSE_PIECES) ?? []).map((text) =>
    text.length > 2 && text.startsWith('`') ? { text: text.slice(1, -1), code: true } : { text, code: false }
  )
}

function keyOf(piece: Piece): string {
  return piece.code ? `\`${piece.text}` : piece.text
}

function runsOf(pieces: readonly Piece[], hunks: readonly DiffHunk[], own: DiffHunk['kind']): TextRun[] {
  const marks = hunks
    .filter((hunk) => hunk.kind === 'same' || hunk.kind === own)
    .flatMap((hunk) => hunk.lines.map(() => hunk.kind === own))
  const runs: TextRun[] = []
  pieces.forEach((piece, index) => {
    const between = piece.text.trim() === '' && marks[index - 1] === true && marks[index + 1] === true
    const marked = marks[index] === true || between
    const last = runs[runs.length - 1]
    if (last && last.code === piece.code && last.marked === marked) {
      runs[runs.length - 1] = { ...last, text: last.text + piece.text }
    } else {
      runs.push({ ...piece, marked })
    }
  })
  return runs
}
