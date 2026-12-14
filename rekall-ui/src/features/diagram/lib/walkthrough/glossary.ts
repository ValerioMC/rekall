import { codeRuns } from '../inline-code'
import type { Term } from '@/features/diagram/model/diagram'

/**
 * The article marks the first use of each term, across its prose in the order it is read, so a
 * reader meets a definition once and is not interrupted at every repeat.
 */

export interface ProseRun {
  readonly text: string
  readonly code: boolean
  readonly term: Term | null
}

/** One block of prose the article shows, under an id its component asks for. */
export interface ProseBlock {
  readonly id: string
  readonly text: string
}

/** Each block's runs, with only the first use of each term across the blocks marked. */
export function glossedBlocks(blocks: readonly ProseBlock[], terms: readonly Term[]): Map<string, ProseRun[]> {
  const glossary = new Glossary(terms)
  return new Map(blocks.map((block) => [block.id, glossary.runsOf(block.text)]))
}

/** The runs of text with no term marked. */
export function plainRuns(text: string): ProseRun[] {
  return codeRuns(text).map((run) => ({ ...run, term: null }))
}

class Glossary {
  private readonly byName = new Map<string, Term>()
  private readonly seen = new Set<Term>()
  private readonly pattern: RegExp | null

  constructor(terms: readonly Term[]) {
    for (const term of terms) for (const name of [term.term, ...term.aliases]) this.byName.set(name.toLowerCase(), term)
    this.pattern = wordPattern([...this.byName.keys()])
  }

  runsOf(text: string): ProseRun[] {
    return codeRuns(text).flatMap((run) => (run.code ? [this.codeRun(run.text)] : this.proseRuns(run.text)))
  }

  private codeRun(text: string): ProseRun {
    return { text, code: true, term: this.firstUse(text) }
  }

  private proseRuns(text: string): ProseRun[] {
    if (this.pattern === null) return [{ text, code: false, term: null }]
    const runs: ProseRun[] = []
    let start = 0
    for (const match of text.matchAll(this.pattern)) {
      const term = this.firstUse(match[0])
      if (term === null) continue
      pushPlain(runs, text.slice(start, match.index))
      runs.push({ text: match[0], code: false, term })
      start = match.index + match[0].length
    }
    pushPlain(runs, text.slice(start))
    return runs
  }

  private firstUse(name: string): Term | null {
    const term = this.byName.get(name.toLowerCase()) ?? null
    if (term === null || this.seen.has(term)) return null
    this.seen.add(term)
    return term
  }
}

function pushPlain(runs: ProseRun[], text: string): void {
  if (text.length > 0) runs.push({ text, code: false, term: null })
}

/** Whole words only, the longest name first so `DFP lane` wins over `DFP`. */
function wordPattern(names: readonly string[]): RegExp | null {
  if (names.length === 0) return null
  const alternatives = [...names].sort((a, b) => b.length - a.length).map(escaped)
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}_])`, 'giu')
}

function escaped(name: string): string {
  return name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
