import { describe, expect, it } from 'vitest'
import MarkdownIt from 'markdown-it'
import { markComponentReferences } from '@/common/markdown/component-reference'
import { rangeOfLast } from '@/features/talk/lib/sentence-range'
import { spokenSentences } from '@/features/voice/lib/spoken-sentences'

const drawn = new MarkdownIt({ html: true, linkify: true })
markComponentReferences(drawn)
drawn.renderer.rules.fence = (tokens, index) =>
  `<details class="md-editor-code" open><summary>${tokens[index]!.info}<span>Copy</span></summary><pre><code>${tokens[index]!.content}</code></pre></details>`

function answer(html: string): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = html
  return root
}

function litOneByOne(markdown: string): (string | undefined)[] {
  const root = answer(drawn.render(markdown))
  const shown = spokenSentences(markdown, false, 'en-US').sentences.map((sentence) => sentence.shown)
  return shown.map((_, index) => rangeOfLast(shown.slice(0, index + 1), root)?.toString().replace(/\s+/g, ' '))
}

describe('the range over the sentence being read', () => {
  it('covers each sentence of an answer in turn, across its markup', () => {
    const markdown = [
      '# What changed',
      'It **runs** now, see `total()` in [the ledger](https://a.b/c). It is\ndone.',
      '- One item. Two sentences.',
      '- The task [[task:RV-12]] waits.',
      '> A quote, from https://a.b/c.'
    ].join('\n\n')

    expect(litOneByOne(markdown)).toEqual([
      'What changed',
      'It runs now, see total() in the ledger.',
      'It is done.',
      'One item.',
      'Two sentences.',
      'The task RV-12 waits.',
      'A quote, from https://a.b/c.'
    ])
  })

  it('finds a repeated sentence in the place that comes after the one before', () => {
    const root = answer('<p>Yes. It runs. Yes.</p>')

    expect(rangeOfLast(['Yes.'], root)?.startOffset).toBe(0)
    expect(rangeOfLast(['Yes.', 'It runs.', 'Yes.'], root)?.startOffset).toBe(14)
  })

  it('looks past the words that are never read', () => {
    const markdown = 'Run this.\n\n```sh\nnpm test\n```\n\n| a |\n|---|\n| npm test |\n\nnpm test'
    const root = answer(drawn.render(markdown))

    const range = rangeOfLast(['Run this.', 'npm test'], root)

    expect(range?.startContainer.parentElement?.tagName).toBe('P')
  })

  it('goes on after a sentence that is not drawn', () => {
    const root = answer('<p>First. Third.</p>')

    expect(rangeOfLast(['First.', 'Second.'], root)).toBeNull()
    expect(rangeOfLast(['First.', 'Second.', 'Third.'], root)?.toString()).toBe('Third.')
  })

  it('is nothing until the sentence has been drawn', () => {
    expect(rangeOfLast(['First.'], answer(''))).toBeNull()
    expect(rangeOfLast(['First sentence.'], answer('<p>First sen</p>'))).toBeNull()
  })
})
