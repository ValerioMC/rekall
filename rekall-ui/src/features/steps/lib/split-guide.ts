export interface SplitGuide {
  readonly idea: string | null
  readonly body: string
  readonly checks: string | null
}

interface Section {
  readonly text: string
  readonly from: number
  readonly until: number
}

const IDEA_LEAD_IN = /^\*\*The idea\.\*\*\s*/
const CHECKS_LEAD_IN = /^\*\*What to check\.\*\*\s*/
const ANY_LEAD_IN = /^\*\*[^*\n]+\.\*\*/
const FENCE = /^\s*(```|~~~)/
const LIST_ITEM = /^(?:[-*+]|\d+\.)\s+\S/

/** Marks each line that is guide text, leaving out fenced code and its fences. */
function liveLines(lines: readonly string[]): boolean[] {
  let inFence = false
  return lines.map((line) => {
    if (FENCE.test(line)) {
      inFence = !inFence
      return false
    }
    return !inFence
  })
}

function indexOfLeadIn(lines: readonly string[], live: readonly boolean[], leadIn: RegExp): number {
  return lines.findIndex((line, index) => live[index] && leadIn.test(line))
}

function nextLeadInAfter(lines: readonly string[], live: readonly boolean[], index: number): number {
  const next = lines.findIndex((line, position) => position > index && live[position] && ANY_LEAD_IN.test(line))
  return next === -1 ? lines.length : next
}

function firstParagraphAfter(lines: readonly string[], live: readonly boolean[], at: number): Section | null {
  const first = lines[at]!.replace(IDEA_LEAD_IN, '')
  const start = first === '' ? firstTextLineAfter(lines, at) : at + 1
  const paragraph = first === '' ? [] : [first]
  let until = start
  while (until < lines.length && lines[until]!.trim() !== '' && !(live[until] && ANY_LEAD_IN.test(lines[until]!))) {
    paragraph.push(lines[until]!)
    until += 1
  }
  const text = paragraph.join(' ').trim()
  return text === '' ? null : { text, from: at, until }
}

function firstTextLineAfter(lines: readonly string[], at: number): number {
  let index = at + 1
  while (index < lines.length && lines[index]!.trim() === '') index += 1
  return index
}

function sectionAfter(lines: readonly string[], live: readonly boolean[], at: number): Section | null {
  const until = nextLeadInAfter(lines, live, at)
  const text = [lines[at]!.replace(CHECKS_LEAD_IN, ''), ...lines.slice(at + 1, until)].join('\n').trim()
  return text === '' ? null : { text, from: at, until }
}

function withoutSections(lines: readonly string[], sections: readonly (Section | null)[]): string {
  const taken = sections.filter((section): section is Section => section !== null)
  return lines
    .filter((_, index) => !taken.some((section) => index >= section.from && index < section.until))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * A guide cut by the two bold lead-ins sessions write: the paragraph after `**The idea.**` and the
 * section from `**What to check.**` to the next lead-in or the end. A guide with neither comes back whole as the body.
 */
export function splitGuide(markdown: string): SplitGuide {
  const lines = markdown.split('\n')
  const live = liveLines(lines)
  const ideaAt = indexOfLeadIn(lines, live, IDEA_LEAD_IN)
  const checksAt = indexOfLeadIn(lines, live, CHECKS_LEAD_IN)
  const idea = ideaAt === -1 ? null : firstParagraphAfter(lines, live, ideaAt)
  const checks = checksAt === -1 ? null : sectionAfter(lines, live, checksAt)
  if (idea === null && checks === null) return { idea: null, body: markdown, checks: null }
  return { idea: idea?.text ?? null, body: withoutSections(lines, [idea, checks]), checks: checks?.text ?? null }
}

/** How many separate checks a checks section lists; zero when it is prose and not a list. */
export function countChecks(checks: string): number {
  return checks.split('\n').filter((line) => LIST_ITEM.test(line)).length
}
