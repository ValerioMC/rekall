/** A paragraph of the answer cut at its `[[chapter:N]]` markers: prose, then the chapters (counted from 1) that expand it. */
export type AnswerRun = { readonly kind: 'prose'; readonly text: string } | { readonly kind: 'chapter'; readonly number: number }

const MARKER = /\[\[chapter:(\d+)\]\]/g

export function answerRuns(paragraph: string): AnswerRun[] {
  const runs: AnswerRun[] = []
  let start = 0
  for (const match of paragraph.matchAll(MARKER)) {
    pushProse(runs, paragraph.slice(start, match.index))
    runs.push({ kind: 'chapter', number: Number(match[1]) })
    start = match.index + match[0].length
  }
  pushProse(runs, paragraph.slice(start))
  return runs
}

function pushProse(runs: AnswerRun[], text: string): void {
  const trimmed = text.trim()
  if (trimmed.length > 0) runs.push({ kind: 'prose', text: trimmed })
}
