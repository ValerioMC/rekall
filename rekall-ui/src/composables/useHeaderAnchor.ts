import { computed, onBeforeUnmount, ref, shallowRef, watch, type ComputedRef } from 'vue'

interface Claim {
  owner: symbol
  anchor: string | undefined
}

const claim = shallowRef<Claim | null>(null)
const customHeaderCount = ref(0)

/** What the header's `/rk` field shows for the screen in view; `undefined` leaves it to the selected task or scope. */
export function useHeaderAnchor(): ComputedRef<string | undefined> {
  return computed(() => claim.value?.anchor)
}

/** A screen tells the persistent header where it is. Only the screen that set it can clear it, so a swap never blanks the bar. */
export function claimHeaderAnchor(anchor: () => string | undefined): void {
  const owner = Symbol('header-anchor')
  watch(anchor, (value) => (claim.value = { owner, anchor: value }), { immediate: true })
  onBeforeUnmount(() => {
    if (claim.value?.owner === owner) claim.value = null
  })
}

/** Whether a screen that draws its own header (`AppCatalogHeader`) is still mounted. */
export function useHasCustomHeader(): ComputedRef<boolean> {
  return computed(() => customHeaderCount.value > 0)
}

/** A screen that draws its own header holds the header slots until it has finished leaving. */
export function claimCustomHeader(): void {
  customHeaderCount.value += 1
  onBeforeUnmount(() => {
    customHeaderCount.value = Math.max(0, customHeaderCount.value - 1)
  })
}
