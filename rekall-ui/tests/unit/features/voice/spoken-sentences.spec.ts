import { describe, expect, it } from 'vitest'
import { spokenSentences } from '@/features/voice/lib/spoken-sentences'
import type { VoiceLanguage } from '@/features/voice/model/voice'

function read(markdown: string, language: VoiceLanguage = 'en-US'): string[] {
  return spokenSentences(markdown, false, language).sentences.map(({ text }) => text)
}

function readSoFar(markdown: string): string[] {
  return spokenSentences(markdown, true, 'en-US').sentences.map(({ text }) => text)
}

const ANSWERS: ReadonlyArray<readonly [string, string]> = [
  ['the answer of a talk', 'I changed step 2. A line with no discount says 0.00, so it still adds up.\n\n---\n\n```csv\ndate,net\n```\n'],
  ['a closing line right under the text', 'First sentence. And the second one\n---\nBelow the line. Not read.'],
  ['every kind of mark', 'A **bold. word** and `code. here`. An *odd* a_b name, [a link. here](https://a.b/c). ~~Gone. now~~ [[task:RV-12]] ends. Two * three is 6. See https://a.b/c.d?e=f. The end'],
  ['a report', '# What I found\n\nThe total is wrong. It is **twice** too big!\n\n1. Fix it. It is short\n2. Add a test\n\n> Quoted. Words\n> on two lines.\n\n| a. b | c |\n|---|---|\n| One. Two | d |\n\nAfter the table, 5 rows. 100 euros'],
  ['nested lists', '- One. Two\n  - Three. Four\n\n    Five. Six\n- [ ] Seven. Eight\n\nText\n* Nine. Ten\n\n```\ncode\n```\n1. Eleven'],
  ['an answer in Italian', "Sì. Ho spostato lo sconto prima dell'IVA. C'è una cosa da decidere: teniamo la colonna? Il 5 marzo va bene.\n\n- Prima voce. Con due frasi\n- Seconda voce"]
]

describe('the sentences read from an answer', () => {
  it('are those of paragraphs, headings, list items and quotes', () => {
    expect(read('# The export\n\nIt runs. Is it *really* **done**?\n\n- First item\n- Second. Third\n\n1. Fourth\n\n> A quote\n> on two lines.')).toEqual([
      'The export',
      'It runs.',
      'Is it really done?',
      'First item',
      'Second.',
      'Third',
      'Fourth',
      'A quote on two lines.'
    ])
  })

  it('are split by the rules of the language', () => {
    expect(read("Sì, è fatto! Il 5 è chiuso. C'è altro?", 'it-IT')).toEqual(['Sì, è fatto!', 'Il 5 è chiuso.', "C'è altro?"])
    expect(read('Version 1.2.3 is out. It costs 0.50 dollars.')).toEqual(['Version 1.2.3 is out.', 'It costs 0.50 dollars.'])
  })

  it('say a link by its text, code as it is written and a reference by its name', () => {
    expect(read('See [the guide](https://a.b/c), run `cargo test -p x` and read [[task:RV-12]], [[page:How it works]], [[connection:prod]] and [[Ledger]].')).toEqual([
      'See the guide, run cargo test -p x and read RV-12, How it works, prod and Ledger.'
    ])
  })

  it.each([
    ['a block of code', '```js\nlet a = 1. Two\n```'],
    ['indented code', '    let a = 1. Two'],
    ['a table', '| One. Two | b |\n|---|---|\n| Three. Four | d |'],
    ['an image', '![A picture. Of it](x.png)'],
    ['a block of HTML', '<details>\nHidden. Text\n</details>'],
    ['a bare address', 'https://a.b/c.d?e=f'],
    ['an address used as its own link', '[https://a.b/c](https://a.b/c)'],
    ['a line with nothing to say', '… ✅']
  ])('leave out %s', (_what, block) => {
    expect(read(`Before it.\n\n${block}\n\nAfter it.`)).toEqual(['Before it.', 'After it.'])
  })

  it('leave out the address inside a sentence, and keep it in what the screen shows', () => {
    const { sentences } = spokenSentences('Open https://a.b/c?d=1. README.md says more.', false, 'en-US')

    expect(sentences).toEqual([
      { text: 'Open.', shown: 'Open https://a.b/c?d=1.' },
      { text: 'README.md says more.', shown: 'README.md says more.' }
    ])
  })

  it('leave out the tags of HTML and the box of a task, not the words beside them', () => {
    expect(read('- [x] Press <kbd>Enter</kbd> twice')).toEqual(['Press Enter twice'])
  })

  it('stop at the first ---, with or without an empty line before it', () => {
    expect(spokenSentences('It runs.\n\n---\n\nBelow.', true, 'en-US')).toEqual({ sentences: [{ text: 'It runs.', shown: 'It runs.' }], isWhole: true })
    expect(read('It runs. Look below\n---\nBelow.\n\n---\n\nMore.')).toEqual(['It runs.', 'Look below'])
    expect(read('Title\n===\n\nIt runs.\n\n***\n\nStill read.')).toEqual(['Title', 'It runs.', 'Still read.'])
  })
})

describe('an answer that is still arriving', () => {
  it('holds back its last sentence, which may still grow', () => {
    expect(readSoFar('It runs. It is done.')).toEqual(['It runs.'])
    expect(readSoFar('It runs. It is done. Next')).toEqual(['It runs.', 'It is done.'])
    expect(spokenSentences('It runs.', true, 'en-US').isWhole).toBe(false)
    expect(spokenSentences('It runs.', false, 'en-US')).toMatchObject({ sentences: [{ text: 'It runs.' }], isWhole: true })
  })

  it('gives the last sentence of a paragraph once something else begins', () => {
    expect(readSoFar('It runs.\n\n```')).toEqual([])
    expect(readSoFar('It runs.\n\n```js')).toEqual(['It runs.'])
  })

  it('waits for the end of what may become bold, code or a link', () => {
    expect(readSoFar('It runs. A **bold. Word')).toEqual(['It runs.'])
    expect(readSoFar('It runs. A **bold. Word** is here. Next')).toEqual(['It runs.', 'A bold.', 'Word is here.'])
    expect(readSoFar('It runs. A snake_case name. Next')).toEqual(['It runs.', 'A snake_case name.'])
  })

  it.each(ANSWERS)('never changes a sentence it gave: %s', (_what, answer) => {
    for (const language of ['en-US', 'it-IT'] as const) {
      const { sentences: whole } = spokenSentences(answer, false, language)
      let given = 0
      for (let length = 0; length <= answer.length; length += 1) {
        const { sentences } = spokenSentences(answer.slice(0, length), true, language)
        expect(sentences).toEqual(whole.slice(0, sentences.length))
        expect(sentences.length).toBeGreaterThanOrEqual(given)
        given = sentences.length
      }
      expect(given).toBeGreaterThanOrEqual(whole.length - 1)
    }
  })
})
