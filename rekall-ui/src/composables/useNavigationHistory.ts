import { computed, onUnmounted, readonly, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useRouter, type NavigationFailure } from 'vue-router'
import { namePlace, type Place, type PlaceCatalog, type PlaceName } from '@/common/shell/history-place'
import {
  EMPTY_TRAIL,
  nameUnnamed,
  parseTrail,
  reachOf,
  recordPop,
  recordPush,
  recordReplace,
  type TrailAddress,
  type TrailEntry,
  type TrailRecord
} from '@/common/shell/history-trail'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import { useConsoleStore } from '@/stores/console.store'

export interface TrailPlace {
  readonly position: number
  readonly place: Place
}

/** The named places on each side of the current one, nearest first, and the current one. */
export interface TrailPlaces {
  readonly back: readonly TrailPlace[]
  readonly here: TrailPlace | null
  readonly forward: readonly TrailPlace[]
}

export interface NavigationHistory {
  readonly canGoBack: Readonly<Ref<boolean>>
  readonly canGoForward: Readonly<Ref<boolean>>
  readonly entries: ComputedRef<TrailPlaces>
  goBack(): void
  goForward(): void
  goTo(position: number): void
}

const TRAIL_STORAGE_KEY = 'rekall.history-trail.v1'

/**
 * The reader's back and forward reach, read from the router's own history entry, which records
 * the entry on each side of it and its position. A trail of the window's places, kept in session
 * storage and named from the console's catalog, exists only to name and reach entries; the
 * router's state stays where the reader is.
 */
export function useNavigationHistory(): NavigationHistory {
  const router = useRouter()
  const store = useConsoleStore()
  const sections = useProjectSectionsStore()
  const components = useProjectComponentsStore()
  const canGoBack = ref(false)
  const canGoForward = ref(false)
  const trail = ref<TrailRecord>(readTrail())
  let popped = false

  function readReach(): void {
    const entry = router.options.history.state
    canGoBack.value = typeof entry.back === 'string'
    canGoForward.value = typeof entry.forward === 'string'
  }

  function currentPosition(): number | null {
    const position = router.options.history.state.position
    return typeof position === 'number' ? position : null
  }

  function catalog(): PlaceCatalog {
    return {
      loaded: !store.isLoading,
      tasks: store.tasks,
      projects: store.projects,
      companies: store.companies,
      documents: store.documents,
      sectionsOf: sections.sectionsOf,
      componentsOf: components.componentsOf
    }
  }

  function placeOf(address: TrailAddress, stored: PlaceName | null): Place {
    return namePlace(router.resolve(address), catalog(), stored)
  }

  /** Before the catalog arrives, or once the place is gone, the name already stored is the best there is. */
  function nameToStore(address: TrailAddress, stored: PlaceName | null): PlaceName | null {
    if (store.isLoading) return stored
    const { title, context, kind, gone } = placeOf(address, stored)
    return gone ? stored : { title, context, kind }
  }

  function storedNameAt(position: number, address: TrailAddress): PlaceName | null {
    const entry = trail.value.entries.find((candidate) => candidate.position === position)
    return entry?.address.path === address.path ? entry.name : null
  }

  function currentEntry(position: number): TrailEntry {
    const { path, query } = router.currentRoute.value
    const address = { path, query }
    return { position, address, name: nameToStore(address, storedNameAt(position, address)) }
  }

  function namedEntry(entry: TrailEntry): TrailPlace {
    return { position: entry.position, place: placeOf(entry.address, entry.name) }
  }

  function namedReach(): TrailPlaces {
    const { back, here, forward } = reachOf(trail.value)
    return { back: back.map(namedEntry), here: here && namedEntry(here), forward: forward.map(namedEntry) }
  }

  function recordSettled(failure: NavigationFailure | void): void {
    const wasPop = popped
    popped = false
    const position = currentPosition()
    if (failure || position === null) return
    saveTrail(nextTrail(trail.value, position, wasPop))
  }

  function nextTrail(record: TrailRecord, position: number, wasPop: boolean): TrailRecord {
    if (wasPop) return recordPop(record, position)
    const entry = currentEntry(position)
    return position === record.current ? recordReplace(record, entry) : recordPush(record, entry)
  }

  /** Mounting, a reload included, settles on an entry the record may already hold: it is rewritten, nothing dropped. */
  function recordMounted(): void {
    const position = currentPosition()
    if (position !== null) saveTrail(recordReplace(trail.value, currentEntry(position)))
  }

  function saveTrail(record: TrailRecord): void {
    trail.value = record
    writeTrail(record)
  }

  readReach()
  onUnmounted(router.afterEach(readReach))
  onUnmounted(router.options.history.listen(() => (popped = true)))
  onUnmounted(router.afterEach((_to, _from, failure) => recordSettled(failure)))
  recordMounted()
  watch(
    () => store.isLoading,
    (loading) => {
      if (!loading) saveTrail(nameUnnamed(trail.value, (address) => nameToStore(address, null)))
    }
  )

  return {
    canGoBack: readonly(canGoBack),
    canGoForward: readonly(canGoForward),
    entries: computed(namedReach),
    goBack: () => {
      if (canGoBack.value) router.back()
    },
    goForward: () => {
      if (canGoForward.value) router.forward()
    },
    goTo: (position: number) => {
      const current = currentPosition()
      if (current !== null && position !== current) router.go(position - current)
    }
  }
}

/** Storage may be blocked: the trail then starts empty and the arrows still read the router alone. */
function readTrail(): TrailRecord {
  try {
    return parseTrail(sessionStorage.getItem(TRAIL_STORAGE_KEY))
  } catch {
    return EMPTY_TRAIL
  }
}

/** Storage may be full or blocked: the trail then lasts until a reload instead of beyond it. */
function writeTrail(record: TrailRecord): void {
  try {
    sessionStorage.setItem(TRAIL_STORAGE_KEY, JSON.stringify(record))
  } catch {
    return
  }
}
