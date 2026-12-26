import MarkdownIt from 'markdown-it'
import { REFERENCE_TOKEN, markComponentReferences, referenceName } from '@/common/markdown/component-reference'
import type { VoiceLanguage } from '@/features/voice/model/voice'

type Token = ReturnType<MarkdownIt['parse']>[number]

export interface SpokenSentence {
  readonly text: string
  readonly shown: string
}

export interface SpokenSentences {
  readonly sentences: readonly SpokenSentence[]
  readonly isWhole: boolean
}

interface Piece {
  readonly kind: 'text' | 'fixed' | 'address'
  readonly text: string
}

interface Outline {
  readonly text: string
  readonly addresses: ReadonlyMap<number, string>
}

const ADDRESS_PLACE = 'Ⓐ'
const BARE_ADDRESS = /^\s*[a-z][a-z\d+.-]*:\/\/\S+\s*$/i
const TASK_BOX = /^\[[ x]\]\s+/i
const SAYS_SOMETHING = /[\p{L}\p{N}]/u
const AFTER_LAST_LETTER = /[^\p{L}]+$/u
const MARK_STILL_OPEN = /[`[|]|\*+(?=[^\s*])|(?<![\p{L}\p{N}_])_+(?=[^\s_])|~~+(?=[^\s~])|<(?=[a-z/!?])/iu

const FIXED_WORDS: Readonly<Record<string, (token: Token) => string>> = {
  code_inline: ({ content }) => content,
  [REFERENCE_TOKEN]: ({ content }) => referenceName(content),
  softbreak: () => ' ',
  hardbreak: () => '\n',
  html_inline: () => ' '
}

const parser = new MarkdownIt({ html: true, linkify: true }).disable('reference')
parser.linkify.set({ fuzzyLink: false, fuzzyEmail: false })
markComponentReferences(parser)

export function spokenSentences(markdown: string, isArriving: boolean, language: VoiceLanguage): SpokenSentences {
  const tokens = parser.parse(isArriving ? untilLastLetter(markdown) : markdown, {})
  const end = tokens.findIndex(endsSpokenPart)
  const isOver = end >= 0
  const growing = isArriving && !isOver ? textStillOpen(tokens) : undefined
  const segmenter = new Intl.Segmenter(language, { granularity: 'sentence' })
  return {
    sentences: readableTexts(isOver ? tokens.slice(0, end) : tokens).flatMap((text) =>
      text === growing ? growingSentences(text, segmenter) : sentencesOf(outlineOf(piecesOf(text)), segmenter)
    ),
    isWhole: isOver || !isArriving
  }
}

function endsSpokenPart({ type, markup }: Token): boolean {
  return markup.startsWith('-') && (type === 'hr' || type === 'heading_close')
}

function textStillOpen(tokens: readonly Token[]): Token | undefined {
  const last = tokens.filter(({ nesting }) => nesting !== -1).at(-1)
  return last?.type === 'inline' ? last : undefined
}

function readableTexts(tokens: readonly Token[]): readonly Token[] {
  let isInTable = false
  return tokens.filter(({ type }) => {
    if (type === 'table_open' || type === 'table_close') isInTable = type === 'table_open'
    return type === 'inline' && !isInTable
  })
}

function growingSentences(text: Token, segmenter: Intl.Segmenter): readonly SpokenSentence[] {
  const { text: outline, addresses } = outlineOf(untilOpenMark(piecesOf(text)))
  const settled = untilLastLetter(outline)
  const last = [...segmenter.segment(settled)].at(-1)
  return sentencesOf({ text: settled.slice(0, last?.index ?? 0), addresses }, segmenter)
}

function sentencesOf({ text, addresses }: Outline, segmenter: Intl.Segmenter): readonly SpokenSentence[] {
  return [...segmenter.segment(text)]
    .map(({ index, segment }) => sentenceAt(index, segment, addresses))
    .filter((sentence) => SAYS_SOMETHING.test(sentence.text))
}

function sentenceAt(start: number, segment: string, addresses: ReadonlyMap<number, string>): SpokenSentence {
  const characters = segment.split('').map((character, index) => ({ character, address: addresses.get(start + index) }))
  const spoken = characters.map(({ character, address }) => (address === undefined ? character : '')).join('')
  return {
    text: spoken.replace(/\s+/g, ' ').replace(/ (?=[.,;:!?)])/g, '').trim(),
    shown: characters.map(({ character, address }) => address ?? character).join('').trim()
  }
}

function piecesOf({ children }: Token): readonly Piece[] {
  const pieces: Piece[] = []
  let isAutomaticLink = false
  for (const token of children ?? []) {
    if (token.type === 'link_open') isAutomaticLink = token.info === 'auto'
    else if (token.type === 'link_close') isAutomaticLink = false
    else if (token.type === 'text') pieces.push(textPiece(token.content, isAutomaticLink, pieces.length === 0))
    else pieces.push({ kind: 'fixed', text: FIXED_WORDS[token.type]?.(token) ?? '' })
  }
  return pieces
}

function textPiece(text: string, isAutomaticLink: boolean, isFirst: boolean): Piece {
  if (isAutomaticLink || BARE_ADDRESS.test(text)) return { kind: 'address', text }
  return { kind: 'text', text: isFirst ? text.replace(TASK_BOX, '') : text }
}

function outlineOf(pieces: readonly Piece[]): Outline {
  const addresses = new Map<number, string>()
  let text = ''
  for (const piece of pieces) {
    if (piece.kind === 'address') addresses.set(text.length, piece.text)
    text += piece.kind === 'address' ? ADDRESS_PLACE : piece.text
  }
  return { text, addresses }
}

function untilOpenMark(pieces: readonly Piece[]): readonly Piece[] {
  const marked = pieces.findIndex(({ kind, text }) => kind === 'text' && MARK_STILL_OPEN.test(text))
  const last = pieces[marked]
  if (!last) return pieces
  return [...pieces.slice(0, marked), { ...last, text: last.text.slice(0, last.text.search(MARK_STILL_OPEN)) }]
}

function untilLastLetter(text: string): string {
  return text.replace(AFTER_LAST_LETTER, '')
}
