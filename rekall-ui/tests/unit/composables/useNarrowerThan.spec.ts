import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, ref, type ComputedRef } from 'vue'
import { useNarrowerThan } from '@/composables/useNarrowerThan'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { installStorage } from '../support/memoryStorage'

function narrowerThanSixtyRem(pixels: number): { narrow: ComputedRef<boolean> } {
  const element = document.createElement('div')
  Object.defineProperty(element, 'clientWidth', { value: pixels })
  let narrow!: ComputedRef<boolean>
  mount(
    defineComponent({
      setup() {
        narrow = useNarrowerThan(ref(element), 60)
        return () => null
      }
    })
  )
  return { narrow }
}

describe('useNarrowerThan', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    vi.stubGlobal('ResizeObserver', undefined)
  })

  afterEach(() => vi.unstubAllGlobals())

  it('waits for the first resize delivery before reading layout in the browser', () => {
    let deliver = () => {}
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) {
        deliver = callback
      }

      observe() {}
      disconnect() {}
    })
    const { narrow } = narrowerThanSixtyRem(959)

    expect(narrow.value).toBe(false)
    deliver()
    expect(narrow.value).toBe(true)
  })

  it('compares the element with the threshold in rem at the default text scale', () => {
    expect(narrowerThanSixtyRem(959).narrow.value).toBe(true)
    expect(narrowerThanSixtyRem(960).narrow.value).toBe(false)
  })

  it('moves the threshold with the text scale', () => {
    usePreferencesStore().scale = 125

    expect(narrowerThanSixtyRem(1100).narrow.value).toBe(true)
    expect(narrowerThanSixtyRem(1200).narrow.value).toBe(false)
  })

  it('is not narrow before the element has a width', () => {
    expect(narrowerThanSixtyRem(0).narrow.value).toBe(false)
  })
})
