import { MERMAID_FENCE_CLASS } from '@/common/markdown/mermaid-fence'
import { drawnText, rangeBetween } from '@/common/markdown/text-matches'

const NEVER_READ = `.md-editor-code, table, .${MERMAID_FENCE_CLASS}`
const SPACE = /\s/
const SPACES = /\s+/g

export function rangeOfLast(sentences: readonly string[], answer: Element): Range | null {
  const drawn = drawnText(answer, (element) => element.matches(NEVER_READ))
  const letters = lettersIn(drawn.text)
  const written = drawn.text.replace(SPACES, '')
  let start = -1
  let end = 0
  for (const sentence of sentences) {
    const words = sentence.replace(SPACES, '')
    start = written.indexOf(words, end)
    if (start >= 0) end = start + words.length
  }
  const first = letters[start]
  const last = letters[end - 1]
  return first === undefined || last === undefined ? null : rangeBetween(drawn, first, last + 1)
}

function lettersIn(text: string): readonly number[] {
  const offsets: number[] = []
  for (let at = 0; at < text.length; at += 1) {
    if (!SPACE.test(text.charAt(at))) offsets.push(at)
  }
  return offsets
}
