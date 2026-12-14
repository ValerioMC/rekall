export type ReviewKeyAction = 'next' | 'previous' | 'open'

const ACTIONS: Readonly<Record<string, ReviewKeyAction>> = { j: 'next', k: 'previous', Enter: 'open' }

/** The move a bare key stands for on the Review screen: J and K move through the claims, Enter opens the selected one. */
export function reviewKeyAction(event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'repeat'>): ReviewKeyAction | null {
  if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return null
  return ACTIONS[event.key.length === 1 ? event.key.toLowerCase() : event.key] ?? null
}
