/** Where each occurrence of `query` starts in `text`, ignoring case; occurrences never overlap. */
export function matchOffsets(text: string, query: string): number[] {
  if (!query) return []
  const haystack = text.toLowerCase()
  const needle = query.toLowerCase()
  const offsets: number[] = []
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) {
    offsets.push(at)
  }
  return offsets
}

interface TextSlice {
  readonly node: Text
  readonly start: number
}

export interface DrawnText {
  readonly text: string
  readonly slices: readonly TextSlice[]
}

export function drawnText(root: Node, leftOut: (element: Element) => boolean = () => false): DrawnText {
  const slices: TextSlice[] = []
  let text = ''
  const visit = (node: Node): void => {
    if (node instanceof Text) {
      slices.push({ node, start: text.length })
      text += node.data
      return
    }
    if (node instanceof Element && leftOut(node)) return
    node.childNodes.forEach(visit)
  }
  visit(root)
  return { slices, text }
}

export function rangeBetween({ slices }: DrawnText, start: number, end: number): Range | null {
  const first = slices.find((slice) => start < slice.start + slice.node.length)
  const last = slices.find((slice) => end <= slice.start + slice.node.length)
  if (!first || !last) return null
  const range = document.createRange()
  range.setStart(first.node, start - first.start)
  range.setEnd(last.node, end - last.start)
  return range
}

/**
 * One range per occurrence of `query` in the text under `root`. The text is read as one string, so
 * an occurrence may cross inline markup (`foo **bar**` matches "foo bar").
 */
export function findTextRanges(root: Node, query: string): Range[] {
  const drawn = drawnText(root)
  return matchOffsets(drawn.text, query).flatMap((offset) => rangeBetween(drawn, offset, offset + query.length) ?? [])
}
