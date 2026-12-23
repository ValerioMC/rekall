import { afterEach, describe, expect, it } from 'vitest'
import { elementWord } from '@/features/talk/lib/element-word'
import { describeElement, meaningfulElement } from '@/features/talk/lib/pointed-element'

function on(html: string, selector: string): Element {
  document.body.innerHTML = html
  return document.querySelector(selector)!
}

describe('what was pointed at', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it.each([
    ['a test id', '<section data-testid="pieces"><p><b>Store</b></p></section>', 'section'],
    ['a control', '<div data-testid="row"><button><span><b>Accept</b></span></button></div>', 'button'],
    ['a role', '<div role="tab"><b>Plan</b></div>', '[role=tab]'],
    ['a list item', '<ul data-testid="list"><li><b>Store</b></li></ul>', 'li'],
    ['a table row', '<table data-testid="t"><tbody><tr><td><b>Store</b></td></tr></tbody></table>', 'tr'],
    ['a paragraph of a page', '<article data-testid="page"><div class="md-editor-preview"><p>Open <b>Settings</b></p></div></article>', 'p'],
    ['a link inside that paragraph', '<div class="md-editor-preview"><p>Open <a href="/x"><b>Settings</b></a></p></div>', 'a'],
    ['a list item, not the paragraph it wraps', '<div class="md-editor-preview"><ul><li><p><b>Store</b></p></li></ul></div>', 'li'],
    ['itself when nothing around it does', '<div><b>Store</b></div>', 'b']
  ])('is the nearest thing that means something: %s', (_name, html, expected) => {
    const inner = on(html, 'b')

    expect(meaningfulElement(inner)).toBe(document.querySelector(expected))
  })

  it.each([
    ['its aria-label', '<section aria-label="Pieces" aria-labelledby="n"><h2>Heading</h2></section><i id="n">Named</i>', 'Pieces'],
    ['what labels it', '<section aria-labelledby="n"><h2>Heading</h2></section><i id="n">Named</i>', 'Named'],
    ['its first heading', '<section><p>Intro</p><h2>Heading</h2></section>', 'Heading'],
    ['its own text', '<section><p>Store</p><p>Panel</p></section>', 'Store Panel'],
    ['its tag', '<section></section>', 'section']
  ])('is called by %s', (_name, html, label) => {
    expect(describeElement(on(html, 'section')).label).toBe(label)
  })

  it('calls a paragraph by its first words', () => {
    const paragraph = on('<div class="md-editor-preview"><p>Open <strong>Settings</strong> to choose.</p></div>', 'p')

    expect(describeElement(paragraph).label).toBe('Open Settings to choose.')
    expect(elementWord(paragraph.localName)).toBe('paragraph')
  })

  it('collapses and cuts what it shows, and finds the nearest test id', () => {
    const list = on(`<div data-testid="pieces"><ul><li>one  two\n</li><li>${'x'.repeat(300)}</li></ul></div>`, 'ul')

    expect(describeElement(list)).toEqual({
      label: `one two ${'x'.repeat(72)}…`,
      tag: 'ul',
      testId: 'pieces',
      text: `one two ${'x'.repeat(232)}…`
    })
  })

  it('never reads what a field holds', () => {
    const form = on('<form><label>Token <input type="password" value="hunter2"></label><textarea>draft</textarea><select><option selected>Secret</option></select></form>', 'form')
    const password = form.querySelector('input')!

    expect(describeElement(form).text).toBe('Token')
    expect(describeElement(password)).toEqual({ label: 'Token', tag: 'input', testId: null, text: null })
    expect(describeElement(form.querySelector('textarea')!)).toMatchObject({ label: 'textarea', text: null })
  })
})
