import { computed, onUnmounted, readonly, ref, type ComputedRef, type Ref } from 'vue'
import { useRouter, type NavigationFailure } from 'vue-router'
import {
  EMPTY_TRAIL,
  parseTrail,
  reachOf,
  recordPop,
  recordPush,
  recordReplace,
  type TrailEntry,
  type TrailReach,
  type TrailRecord
} from '@/common/shell/history-trail'

export interface NavigationHistory {
  readonly canGoBack: Readonly<Ref<boolean>>
  readonly canGoForward: Readonly<Ref<boolean>>
  readonly entries: ComputedRef<TrailReach>
  goBack(): void
  goForward(): void
  goTo(position: number): void
}

const TRAIL_STORAGE_KEY = 'rekall.history-trail.v1'

/**
 * The reader's back and forward reach, read from the router's own history entry, which records
 * the entry on each side of it and its position. A trail of the window's places, kept in session
 * storage, exists only to name and reach entries; the router's state stays where the reader is.
 */
export function useNavigationHistory(): NavigationHistory {
  const router = useRouter()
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

  function currentEntry(position: number): TrailEntry {
    const { path, query } = router.currentRoute.value
    return { position, address: { path, query } }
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

  return {
    canGoBack: readonly(canGoBack),
    canGoForward: readonly(canGoForward),
    entries: computed(() => reachOf(trail.value)),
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
