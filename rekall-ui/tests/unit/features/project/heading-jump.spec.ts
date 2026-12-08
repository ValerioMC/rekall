import { afterEach, describe, expect, it, vi } from 'vitest'
import { jumpToHeading } from '@/features/project/lib/heading-jump'

afterEach(() => {
  delete document.documentElement.dataset.motion
})

describe('scrolling to a document heading', () => {
  it.each([
    { motion: 'full', behavior: 'smooth' },
    { motion: 'reduced', behavior: 'instant' }
  ])('uses $behavior with $motion motion', ({ motion, behavior }) => {
    document.documentElement.dataset.motion = motion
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
