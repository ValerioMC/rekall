import { describe, expect, it } from 'vitest'
import {
  bringsNothing,
  countStates,
  differencesIn,
  entriesOf,
  importPlaces,
  wouldChange
} from '@/features/principles/lib/principle-import'
import {
  closingWords,
  countWords,
  createdPhrase,
  differenceHeading,
  keptWords,
  planWords,
  rewrittenWords,
  stateWords,
  useWords
} from '@/features/principles/lib/principle-import-copy'
import { VALUES_ID } from './principle-fixtures'
import { differentEntry, importEntry, importPreview, importSource, sameEntry } from './principle-import-fixtures'

const topicOnly = importEntry({
  title: 'Map errors once',
  topic: 'Errors',
  state: 'DIFFERENT',
  held: { id: VALUES_ID, topic: 'Interfaces', bodyMarkdown: 'Cut by domain.', otherProjects: [] }
})

describe('the places of a principles file', () => {
  it('keeps the file order and puts the own principles last', () => {
    const preview = importPreview({
      sources: [importSource(), importSource({ framework: 'Axum', use: 'CHOSEN', principles: [importEntry()] })],
      own: [importEntry({ title: 'Keep each crate to its layer' })]
    })

    const places = importPlaces(preview, 'Vega')

    expect(places.map((place) => [place.name, place.kind])).toEqual([
      ['Rust', 'language'],
      ['Axum', 'framework'],
      ['Vega’s own', 'own']
    ])
    expect(places.map((place) => useWords(place, 'Vega'))).toEqual(['Taken whole', '1 chosen', 'Only Vega follows them'])
    expect(countStates(entriesOf(places))).toEqual({ added: 3, same: 1, different: 1 })
    expect(countWords(places[0]!.principles)).toBe('1 new, 1 the same, 1 differs')
  })

  it('puts General first as itself, never as a new language', () => {
    const sources = [importSource(), importSource({ language: 'general', principles: [importEntry()] })]

    const places = importPlaces(importPreview({ sources, newLanguages: ['General'] }), 'Vega')

    expect(places.map((place) => place.kind)).toEqual(['general', 'language'])
    expect(places[0]!.isNew).toBe(false)
  })

  it('marks as new only the framework this library does not hold', () => {
    const preview = importPreview({
      newLanguages: ['java'],
      newFrameworks: ['REST'],
      sources: [
        importSource({ framework: 'REST', principles: [sameEntry] }),
        importSource({ language: 'Java', principles: [importEntry()] }),
        importSource({ language: 'Java', framework: 'REST', principles: [importEntry()] })
      ]
    })

    expect(importPlaces(preview, 'Vega').map((place) => place.isNew)).toEqual([false, true, true])
  })

  it('tells a difference in the text from one in the topic', () => {
    const places = importPlaces(importPreview({ sources: [importSource({ principles: [differentEntry, topicOnly, sameEntry] })] }), 'Vega')
    const [text, topic] = differencesIn(places)

    expect(text).toMatchObject({ place: 'Rust', textDiffers: true, topicDiffers: false, otherProjects: ['Orion', 'Lyra'] })
    expect(topic).toMatchObject({ textDiffers: false, topicDiffers: true, here: { topic: 'Interfaces' }, file: { topic: 'Errors' } })
    expect(differenceHeading([text!])).toBe('1 has another text here')
    expect(differenceHeading([topic!, topic!])).toBe('2 are under another topic here')
    expect(differenceHeading([text!, topic!])).toBe('2 have another text or topic here')
  })

  it('brings nothing only when every principle is the same and the choice stays', () => {
    const same = [importSource({ principles: [sameEntry] })]

    expect(bringsNothing(importPreview({ sources: same, changesChoice: false }))).toBe(true)
    expect(bringsNothing(importPreview({ sources: same, changesChoice: true }))).toBe(false)
    expect(bringsNothing(importPreview({ changesChoice: false }))).toBe(false)
  })

  it('would change nothing until a text is taken when the rest is already here', () => {
    const preview = importPreview({ sources: [importSource({ principles: [sameEntry, differentEntry] })], changesChoice: false })

    expect(wouldChange(preview, [])).toBe(false)
    expect(wouldChange(preview, [VALUES_ID])).toBe(true)
    expect(wouldChange({ ...preview, newTopics: ['Persistence'] }, [])).toBe(true)
  })
})

describe('the words of an import', () => {
  it('names what is created', () => {
    expect(createdPhrase(importPreview())).toBe('')
    expect(createdPhrase(importPreview({ newLanguages: ['SQL'], newTopics: ['Persistence', 'Style'] }))).toBe(
      'the language SQL and the topics Persistence and Style'
    )
  })

  it('says what a principle left out is', () => {
    expect(stateWords(importEntry({ leftOut: true }))).toBe('New, left out')
    expect(stateWords(differentEntry)).toBe('Differs, see above')
  })

  it('plans and reports in numbers', () => {
    const [difference] = differencesIn(importPlaces(importPreview(), 'Vega'))

    expect(planWords({ added: 1, same: 1, different: 1 }, 0, 'Vega', 1)).toBe('Adds 1, rewrites 0. Vega will follow 1 principle.')
    expect(rewrittenWords([])).toBe('every text that was here stayed')
    expect(rewrittenWords([difference!])).toBe('Return errors as values, for Orion and Lyra too')
    expect(rewrittenWords([difference!, difference!, difference!, difference!, difference!])).toContain('and 2 more')
    expect(keptWords(5, 2)).toBe('5 were the same, the rest stay as they were here')
    expect(keptWords(1, 0)).toBe('1 was the same')
    expect(keptWords(0, 0)).toBe('none of them was here before')
  })

  it('closes with what is left out and what applies beyond the file', () => {
    const places = importPlaces(importPreview({ sources: [importSource({ applyingBeyondFile: 3 })] }), 'Vega')

    expect(closingWords(1, places)).toBe(
      '1 stays left out, and 3 more that Rust already held here apply too. Sessions load all of them from the next one you open.'
    )
    expect(closingWords(0, [])).toBe('Sessions load all of them from the next one you open.')
  })
})
