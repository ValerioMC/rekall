import type { PointedElement } from '@/features/talk/model/talk'

const HEADINGS = 'h1, h2, h3, h4, h5, h6, [role="heading"]'
const FIELDS = 'input, textarea, select'
const PARAGRAPH = '.md-editor-preview > p, .md-editor-preview :not(li) > p'
const MEANINGFUL = `[data-testid], button, a, ${FIELDS}, [role]:not([role="presentation"], [role="none"]), ${HEADINGS}, tr, li, ${PARAGRAPH}`
const WITHOUT_VISIBLE_TEXT = `${FIELDS}, script, style, template`

const LABEL_LENGTH = 80
const TEXT_LENGTH = 240

/** The nearest element around `element` that means something to a person. */
export function meaningfulElement(element: Element): Element {
  return element.closest(MEANINGFUL) ?? element
}

/** What a person would call the element and what it shows. A field gives its name, never what was typed in it. */
export function describeElement(element: Element): PointedElement {
  return {
    label: labelOf(element),
    tag: element.localName,
    testId: element.closest('[data-testid]')?.getAttribute('data-testid') ?? null,
    text: cut(visibleText(element), TEXT_LENGTH) || null
  }
}

export function labelOf(element: Element): string {
  const heading = element.querySelector(HEADINGS)
  const name = collapse(element.getAttribute('aria-label') ?? '') || labellingText(element) || (heading && visibleText(heading)) || visibleText(element)
  return cut(name, LABEL_LENGTH) || element.localName
}

function labellingText(element: Element): string {
  const ids = element.getAttribute('aria-labelledby')?.split(/\s+/) ?? []
  const labels = ids.length > 0 ? ids.map((id) => element.ownerDocument.getElementById(id)) : labelsOfField(element)
  return collapse(labels.map((label) => (label ? visibleText(label) : '')).join(' '))
}

function labelsOfField(element: Element): readonly Element[] {
  return element.matches(FIELDS) ? [...((element as HTMLInputElement).labels ?? [])] : []
}

function visibleText(element: Element): string {
  return collapse(textPieces(element).join(' '))
}

function textPieces(node: Node): readonly string[] {
  if (node.nodeType === Node.TEXT_NODE) return [node.textContent ?? '']
  if (!(node instanceof Element) || !showsText(node)) return []
  return [...node.childNodes].flatMap(textPieces)
}

function showsText(element: Element): boolean {
  return !element.matches(WITHOUT_VISIBLE_TEXT) && element.checkVisibility?.() !== false
}

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function cut(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text
}
