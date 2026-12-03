import { afterEach, describe, expect, it, vi } from 'vitest'
import { jumpToHeading } from '@/features/project/lib/heading-jump'

afterEach(() => {
  delete document.documentElement.dataset.motion
  vi.unstubAllGlobals()
})

describe('scrolling to a document heading', () => {
  it.each([
    { motion: 'full', systemReduced: false, behavior: 'smooth' },
    { motion: 'reduced', systemReduced: false, behavior: 'auto' },
    { motion: 'full', systemReduced: true, behavior: 'auto' }
  ])('uses $behavior with $motion motion and system reduction $systemReduced', ({ motion, systemReduced, behavior }) => {
    document.documentElement.dataset.motion = motion
    vi.stubGlobal('matchMedia', () => ({ matches: systemReduced }))
    const article = document.createElement('article')
    const heading = document.createElement('h2')
    const scrollIntoView = vi.fn()
    heading.textContent = 'Alert rules'
    heading.scrollIntoView = scrollIntoView
    article.append(heading)

    jumpToHeading(article, 'Alert rules')

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior, block: 'start' })
  })
})
