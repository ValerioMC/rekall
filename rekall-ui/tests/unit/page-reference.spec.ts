import { describe, expect, it } from 'vitest'
import { pageOptions } from '@/common/markdown/page-completion'
import {
  PAGE_CHIP_CLASS,
  pageChipHtml,
  pageNamed,
  pageReferenceTitle,
  paintPageReferences,
  type ReferencePage
} from '@/common/markdown/page-reference'

const PAGES: ReferencePage[] = [
  { title: 'Deployment', contextTitle: 'Operations', characters: 3180 },
  { title: 'Glossary', contextTitle: 'Team', characters: 1260 }
]

function chipFor(title: string): { root: HTMLElement; chip: HTMLElement } {
  const root = document.createElement('div')
  root.innerHTML = pageChipHtml(title)
  return { root, chip: root.querySelector<HTMLElement>(`.${PAGE_CHIP_CLASS}`)! }
}

describe('page references', () => {
  it('reads the title a reference names, and nothing from one that names something else', () => {
    expect(pageReferenceTitle('page:Release process')).toBe('Release process')
    expect(pageReferenceTitle('  page: Deployment ')).toBe('Deployment')
    expect(pageReferenceTitle('task:RK-12')).toBeNull()
    expect(pageReferenceTitle('Deployment')).toBeNull()
  })

  it('finds a page ignoring case and surrounding spaces', () => {
    expect(pageNamed(PAGES, '  deployment ')?.contextTitle).toBe('Operations')
    expect(pageNamed(PAGES, 'Ghost')).toBeUndefined()
  })

  it('settles a chip against the project: found with its context on hover, or missing', () => {
    const found = chipFor('glossary')
    paintPageReferences(found.root, PAGES)
    expect(found.chip.dataset['state']).toBe('found')
    expect(found.chip.title).toContain('Team')

    const missing = chipFor('Ghost')
    paintPageReferences(missing.root, PAGES)
    expect(missing.chip.dataset['state']).toBe('missing')
    expect(missing.chip.title).toContain('no page titled')
  })

  it('settles a title on the project’s page first, then on one that waits, then on missing', () => {
    const waiting: ReferencePage = { title: 'Monitoring', contextTitle: 'Operations', characters: 90, waiting: true }
    const pages = [...PAGES, { ...waiting, title: 'deployment' }, waiting]

    const stateOf = (title: string): string | undefined => {
      const { root, chip } = chipFor(title)
      paintPageReferences(root, pages)
      return chip.dataset['state']
    }

    expect(stateOf('Deployment')).toBe('found')
    expect(stateOf('monitoring')).toBe('waiting')
    expect(stateOf('Ghost')).toBe('missing')
  })

  it('makes a link of a chip only while it opens something', () => {
    const { root, chip } = chipFor('Deployment')

    paintPageReferences(root, PAGES)
    expect(chip.getAttribute('role')).toBe('link')
    expect(chip.tabIndex).toBe(0)

    paintPageReferences(root, [])
    expect(chip.hasAttribute('role')).toBe(false)
    expect(chip.hasAttribute('tabindex')).toBe(false)
  })

  it('leaves a chip as plain text when the text has no project', () => {
    const plain = chipFor('Deployment')

    paintPageReferences(plain.root, null)

    expect(plain.chip.dataset['state']).toBe('plain')
    expect(plain.chip.hasAttribute('title')).toBe(false)
  })

  it('offers the pages that contain what was typed, each written as a reference to its title', () => {
    const typed = pageOptions(PAGES, 'dep')
    expect(typed.map((option) => option.label)).toEqual(['page:Deployment'])
    expect(typed[0]?.detail).toBe('Operations')
    expect(pageOptions(PAGES, '')).toHaveLength(2)
    expect(pageOptions(PAGES, 'zzz')).toEqual([])
  })
})
