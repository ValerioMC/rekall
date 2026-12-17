const TEXT_INPUT_TYPES: readonly string[] = ['text', 'search', 'url', '']
const EDITABLE_SELECTOR = '[contenteditable="true"], [contenteditable=""]'
const TERMINAL_INPUT_CLASS = 'xterm-helper-textarea'

export type DictationField =
  | { readonly kind: 'input'; readonly element: HTMLInputElement | HTMLTextAreaElement }
  | { readonly kind: 'editable'; readonly element: HTMLElement }

export function focusedDictationField(): DictationField | null {
  const element = document.activeElement
  if (element instanceof HTMLTextAreaElement) return writableInput(element)
  if (element instanceof HTMLInputElement) {
    return TEXT_INPUT_TYPES.includes(element.getAttribute('type') ?? '') ? writableInput(element) : null
  }
  if (element instanceof HTMLElement && element.matches(EDITABLE_SELECTOR)) return { kind: 'editable', element }
  return null
}

export function dictationFieldName(field: DictationField): string {
  const { element } = field
  const labels = field.kind === 'input' ? field.element.labels : null
  return (
    element.getAttribute('aria-label') ||
    labels?.[0]?.textContent?.trim() ||
    element.closest('[aria-label]')?.getAttribute('aria-label') ||
    element.getAttribute('placeholder') ||
    'this field'
  )
}

export function writeIntoFocusedField(text: string): void {
  const field = focusedDictationField()
  if (!field || !text) return
  if (field.kind === 'input') insertIntoInput(field.element, text)
  else document.execCommand('insertText', false, spacedAfter(textBeforeSelection(), text))
}

function writableInput(element: HTMLInputElement | HTMLTextAreaElement): DictationField | null {
  if (element.readOnly || element.disabled || element.classList.contains(TERMINAL_INPUT_CLASS)) return null
  return { kind: 'input', element }
}

function insertIntoInput(element: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  const start = element.selectionStart ?? element.value.length
  const end = element.selectionEnd ?? start
  element.setRangeText(spacedAfter(element.value.slice(0, start), text), start, end, 'end')
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

function textBeforeSelection(): string {
  const selection = window.getSelection()
  const node = selection?.anchorNode
  if (!selection || node?.nodeType !== Node.TEXT_NODE) return ''
  return node.textContent?.slice(0, selection.anchorOffset) ?? ''
}

function spacedAfter(before: string, text: string): string {
  return /\S$/.test(before) ? ` ${text}` : text
}
