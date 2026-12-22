type KeyChord = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>

/** Cmd+Shift+Enter on a Mac, Ctrl+Shift+Enter elsewhere. */
export function sendsTalk(chord: KeyChord, mac: boolean): boolean {
  return chord.key === 'Enter' && chord.shiftKey && !chord.altKey && chord.metaKey === mac && chord.ctrlKey === !mac
}

export function sendShortcutLabel(mac: boolean): string {
  return mac ? '⌘⇧↵' : 'Ctrl+Shift+Enter'
}
