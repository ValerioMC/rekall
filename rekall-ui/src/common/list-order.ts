export type Direction = 'up' | 'down'

/** `ids` with `id` one place earlier or later; the same list when it is already at that end. */
export function movedOne<Id extends string>(ids: readonly Id[], id: Id, direction: Direction): Id[] {
  const from = ids.indexOf(id)
  const to = direction === 'up' ? from - 1 : from + 1
  if (from < 0 || to < 0 || to >= ids.length) return [...ids]
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, id)
  return next
}

/** Whether `id` can move that way: it is listed and not already at that end. */
export function canMove<Id extends string>(ids: readonly Id[], id: Id, direction: Direction): boolean {
  const from = ids.indexOf(id)
  if (from < 0) return false
  return direction === 'up' ? from > 0 : from < ids.length - 1
}

/** `ids` with `id` taking the place `targetId` holds, the ones between shifting over. */
export function movedTo<Id extends string>(ids: readonly Id[], id: Id, targetId: Id): Id[] {
  const from = ids.indexOf(id)
  const to = ids.indexOf(targetId)
  if (from < 0 || to < 0 || from === to) return [...ids]
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, id)
  return next
}
