import { afterEach, describe, expect, it, vi } from 'vitest'
import { EditorView } from '@codemirror/view'
import { dictationFieldName, focusedDictationField, writeIntoField, writeIntoFocusedField } from '@/features/voice/lib/dictation-field'

function focused(html: string): HTMLElement {
  document.body.innerHTML = html
  const element = document.body.querySelector<HTMLElement>('[data-target]')!
  element.focus()
  return element
}

describe('dictation field', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('inserts at the cursor of an input and tells its model', () => {
    const input = focused('<input data-target value="uno tre">') as HTMLInputElement
    input.setSelectionRange(3, 3)
    const heard = vi.fn()
    input.addEventListener('input', heard)

    writeIntoFocusedField('due')

    expect(input.value).toBe('uno due tre')
    expect(heard).toHaveBeenCalled()
  })

  it('types into a rich editor and names it after the section around it', () => {
    const editor = focused('<section aria-label="Description"><div data-target contenteditable="true" tabindex="0"></div></section>')
    const execCommand = vi.fn()
    document.execCommand = execCommand

    writeIntoFocusedField('ciao')

    expect(execCommand).toHaveBeenCalledWith('insertText', false, 'ciao')
    expect(dictationFieldName(focusedDictationField()!)).toBe('Description')
    expect(editor).toBe(document.activeElement)
  })

  it('inserts the final text into the retained editor without stealing focus', () => {
    const view = new EditorView({ doc: 'Ciao', selection: { anchor: 4 }, parent: document.body })
    const button = document.createElement('button')
    document.body.append(button)
    button.focus()
    try {
      writeIntoField({ kind: 'editable', element: view.contentDOM }, 'mondo.')
      expect(view.state.doc.toString()).toBe('Ciao mondo.')
      expect(document.activeElement).toBe(button)
    } finally {
      view.destroy()
    }
  })

  it.each([
    ['a password', '<input data-target type="password">'],
    ['a read only field', '<textarea data-target readonly></textarea>'],
    ['a button', '<button data-target></button>'],
    ['the terminal', '<textarea data-target class="xterm-helper-textarea"></textarea>']
  ])('never writes into %s', (_name, html) => {
    focused(html)

    expect(focusedDictationField()).toBeNull()
  })
})
