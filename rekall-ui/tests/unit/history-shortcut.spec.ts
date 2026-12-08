import { describe, expect, it } from 'vitest'
import { historyDirectionOf, historyShortcutLabel, opensTrail, runsOnMac, trailShortcutLabel } from '@/common/shell/history-shortcut'

const chord = (code: string, held: Partial<Record<'metaKey' | 'altKey' | 'ctrlKey' | 'shiftKey', boolean>>) => ({
  code,
  metaKey: false,
  altKey: false,
  ctrlKey: false,
  shiftKey: false,
  ...held
})

describe('the history shortcut', () => {
  it('is Cmd+Option+Arrow on a Mac', () => {
    expect(historyDirectionOf(chord('ArrowLeft', { metaKey: true, altKey: true }), true)).toBe('back')
    expect(historyDirectionOf(chord('ArrowRight', { metaKey: true, altKey: true }), true)).toBe('forward')
  })

  it('is Alt+Arrow elsewhere', () => {
    expect(historyDirectionOf(chord('ArrowLeft', { altKey: true }), false)).toBe('back')
    expect(historyDirectionOf(chord('ArrowRight', { altKey: true }), false)).toBe('forward')
  })

  it('leaves word and line movement alone', () => {
    expect(historyDirectionOf(chord('ArrowLeft', { altKey: true }), true)).toBeNull()
    expect(historyDirectionOf(chord('ArrowLeft', { metaKey: true }), true)).toBeNull()
    expect(historyDirectionOf(chord('ArrowLeft', {}), false)).toBeNull()
  })

  it('refuses a chord with Shift or Ctrl added, and any other key', () => {
    expect(historyDirectionOf(chord('ArrowLeft', { metaKey: true, altKey: true, shiftKey: true }), true)).toBeNull()
    expect(historyDirectionOf(chord('ArrowLeft', { metaKey: true, altKey: true, ctrlKey: true }), true)).toBeNull()
    expect(historyDirectionOf(chord('ArrowUp', { metaKey: true, altKey: true }), true)).toBeNull()
  })

  it('opens the trail with the down arrow in the same chord', () => {
    expect(opensTrail(chord('ArrowDown', { metaKey: true, altKey: true }), true)).toBe(true)
    expect(opensTrail(chord('ArrowDown', { altKey: true }), false)).toBe(true)
    expect(opensTrail(chord('ArrowDown', { altKey: true }), true)).toBe(false)
    expect(opensTrail(chord('ArrowDown', { altKey: true, shiftKey: true }), false)).toBe(false)
    expect(opensTrail(chord('ArrowLeft', { altKey: true }), false)).toBe(false)
  })

  it('names the chord for the platform', () => {
    expect(historyShortcutLabel('back', true)).toBe('⌘⌥←')
    expect(historyShortcutLabel('forward', false)).toBe('Alt+→')
    expect(trailShortcutLabel(true)).toBe('⌘⌥↓')
    expect(runsOnMac('MacIntel')).toBe(true)
    expect(runsOnMac('Win32')).toBe(false)
  })
})
