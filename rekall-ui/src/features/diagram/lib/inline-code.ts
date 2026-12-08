/** A session writes its explanation as plain text with `code` in backticks; the console shows the code as code and nothing else as markup. */

export interface TextRun {
  readonly text: string
  readonly code: boolean
}

/** Text split at its backticks; with an unmatched backtick the whole text stays plain. */
export function codeRuns(text: string): TextRun[] {
  const ticks = text.split('`').length - 1
  if (ticks % 2 === 1) return [{ text, code: false }]
  return text
    .split('`')
    .map((part, index) => ({ text: part, code: index % 2 === 1 }))
    .filter((run) => run.text.length > 0)
}

export function paragraphsOf(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0)
}
