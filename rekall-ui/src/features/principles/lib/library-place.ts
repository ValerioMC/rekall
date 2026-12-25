import type { LocationQuery, RouteLocationNormalized } from 'vue-router'

type LibraryPlace = Pick<RouteLocationNormalized, 'path' | 'query'>

function withoutSession(query: LocationQuery): string {
  const kept = Object.entries(query).filter(([name, value]) => name !== 'session' && value !== undefined)
  return JSON.stringify(kept.sort(([first], [second]) => first.localeCompare(second)))
}

export function placeKey(place: LibraryPlace): string {
  return `${place.path}?${withoutSession(place.query)}`
}

export function discussionCarriedTo(from: LibraryPlace, to: LibraryPlace, isDiscussion: (session: string) => boolean): string | null {
  const session = from.query.session
  if (typeof session !== 'string' || to.query.session !== undefined || placeKey(from) === placeKey(to)) return null
  return isDiscussion(session) ? session : null
}
