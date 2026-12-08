export type HistoryDirection = 'back' | 'forward'

type KeyChord = Pick<KeyboardEvent, 'code' | 'metaKey' | 'altKey' | 'ctrlKey' | 'shiftKey'>

const DIRECTION_BY_CODE: Readonly<Record<string, HistoryDirection>> = {
  ArrowLeft: 'back',
  ArrowRight: 'forward'
}

export function runsOnMac(platform: string): boolean {
  return /mac/i.test(platform)
}

/**
 * Cmd+Option+Arrow on a Mac, Alt+Arrow elsewhere (the browsers' own chord). Any other modifier
 * on top, Shift included, leaves the key to its text-editing meaning.
 */
export function historyDirectionOf(chord: KeyChord, mac: boolean): HistoryDirection | null {
  const direction = DIRECTION_BY_CODE[chord.code]
  return direction && isHistoryChord(chord, mac) ? direction : null
}

/** The same chord with the down arrow opens the trail of the window's places. */
export function opensTrail(chord: KeyChord, mac: boolean): boolean {
  return chord.code === 'ArrowDown' && isHistoryChord(chord, mac)
}

export function historyShortcutLabel(direction: HistoryDirection, mac: boolean): string {
  return chordLabel(direction === 'back' ? '←' : '→', mac)
}

export function trailShortcutLabel(mac: boolean): string {
  return chordLabel('↓', mac)
}

function isHistoryChord(chord: KeyChord, mac: boolean): boolean {
  return !chord.shiftKey && !chord.ctrlKey && chord.altKey && chord.metaKey === mac
}

function chordLabel(arrow: string, mac: boolean): string {
  return mac ? `⌘⌥${arrow}` : `Alt+${arrow}`
}
