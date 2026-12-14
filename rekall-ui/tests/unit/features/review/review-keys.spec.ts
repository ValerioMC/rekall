import { describe, expect, it } from 'vitest'
import { reviewKeyAction } from '@/features/review/lib/review-keys'

function press(key: string, modifiers: Partial<Pick<KeyboardEvent, 'metaKey' | 'ctrlKey' | 'altKey' | 'repeat'>> = {}) {
  return { key, metaKey: false, ctrlKey: false, altKey: false, repeat: false, ...modifiers }
}

describe('reviewKeyAction', () => {
  it('maps J and K to moving, in either case, and Enter to opening', () => {
    expect(reviewKeyAction(press('j'))).toBe('next')
    expect(reviewKeyAction(press('K'))).toBe('previous')
    expect(reviewKeyAction(press('Enter'))).toBe('open')
  })

  it('leaves every other key alone', () => {
    expect(reviewKeyAction(press('x'))).toBeNull()
    expect(reviewKeyAction(press('a'))).toBeNull()
    expect(reviewKeyAction(press('u'))).toBeNull()
  })

  it('ignores a chord and a held key', () => {
    expect(reviewKeyAction(press('j', { metaKey: true }))).toBeNull()
    expect(reviewKeyAction(press('Enter', { ctrlKey: true }))).toBeNull()
    expect(reviewKeyAction(press('j', { repeat: true }))).toBeNull()
  })
})
