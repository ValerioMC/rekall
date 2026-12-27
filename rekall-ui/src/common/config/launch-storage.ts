import { customRef } from 'vue'

/**
 * The browser storage that launch choices live in. A read through it is tracked and every save
 * triggers it, so each view showing a choice follows a change made in another one.
 */
let announceSave: () => void = () => {}
const launchStorage = customRef<Storage | null>((track, trigger) => {
  announceSave = trigger
  return {
    get: () => {
      track()
      return browserStorage()
    },
    set: () => {}
  }
})

function browserStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** Null when nothing is stored, undefined when the browser refuses storage. */
export function readLaunchChoice(key: string): string | null | undefined {
  const storage = launchStorage.value
  if (!storage) return undefined
  try {
    return storage.getItem(key)
  } catch {
    return undefined
  }
}

export function saveLaunchChoice(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    return false
  }
  announceSave()
  return true
}

export function forgetLaunchChoice(key: string): boolean {
  try {
    window.localStorage.removeItem(key)
  } catch {
    return false
  }
  announceSave()
  return true
}
