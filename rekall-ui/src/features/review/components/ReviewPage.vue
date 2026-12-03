<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import ReviewClaimCard from '@/features/review/components/ReviewClaimCard.vue'
import ReviewEmpty from '@/features/review/components/ReviewEmpty.vue'
import KnowledgeReviewGroup from '@/features/knowledge/components/KnowledgeReviewGroup.vue'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useReviewDecisions, type ReviewDecisionKind } from '@/features/review/composables/useReviewDecisions'
import { useReviewEvidence } from '@/features/review/composables/useReviewEvidence'
import { useReviewKeys } from '@/features/review/composables/useReviewKeys'
import { keyAfterLeaving } from '@/features/review/lib/review-selection'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { useConsoleStore } from '@/stores/console.store'
import type { ReviewItem } from '@/features/catalog/model/review'

/**
 * Review at `/review/:key?`: every claimed step and every task handed in whole, longest waiting
 * first, each a card that carries its own evidence and keys, the one in view open. The queue is the
 * console's, so its length is the Needs me count, the menu badge and the header segment. A decided
 * item leaves it and the next opens. The projects with waiting knowledge changes follow.
 */
const store = useConsoleStore()
const preferences = usePreferencesStore()
const route = useRoute()
const router = useRouter()
const { reviewQueue: items, isLoading } = storeToRefs(store)
const knowledgeChanges = useKnowledgeChangesStore()

const keyInUrl = computed(() => (typeof route.params.key === 'string' ? route.params.key : null))
/** With auto-advance off, a decided item leaves nothing selected until the person picks the next one. */
const waitingForPick = ref(false)
const current = computed(
  () => items.value.find((item) => item.key === keyInUrl.value) ?? (waitingForPick.value ? null : (items.value[0] ?? null))
)

const pageRoot = ref<HTMLElement | null>(null)
const announcement = ref('')
const restoreFocusAfterLeave = ref(false)
const decisions = useReviewDecisions({
  onConfirmed(kind, item) {
    const title = item.stepTitle ?? item.taskTitle
    announcement.value = kind === 'accept' ? `Accepted ${title}` : `Sent back ${title}`
    if (restoreFocusAfterLeave.value) {
      void nextTick(() => {
        restoreFocusAfterLeave.value = false
        focusNextClaim()
      })
    }
  }
})
useReviewEvidence(items)

function show(key: string | null): void {
  const target = key === null ? { name: 'review' } : { name: 'review', params: { key } }
  void router.replace(target)
}

function move(by: 1 | -1): void {
  const at = items.value.findIndex((item) => item.key === current.value?.key)
  const target = items.value[at === -1 ? 0 : Math.min(items.value.length - 1, Math.max(0, at + by))]
  if (target) show(target.key)
}

function shouldRestoreFocus(): boolean {
  const active = document.activeElement
  return active === null || active === document.body || Boolean(pageRoot.value?.contains(active))
}

function focusNextClaim(): void {
  const root = pageRoot.value
  if (!root) return
  const active = document.activeElement
  const focusLost = active === null || active === document.body || !active.isConnected || Boolean(active.closest('[inert]'))
  if (!focusLost) return
  const targetKey = current.value?.key ?? items.value[0]?.key ?? null
  if (targetKey) {
    const selector = `[data-claim-key="${CSS.escape(targetKey)}"]:not([inert]) [data-testid="review-item-title"]`
    root.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })
    return
  }
  root.querySelector<HTMLElement>('[data-testid="review-empty"] a')?.focus({ preventScroll: true })
}

async function decide(kind: ReviewDecisionKind, item: ReviewItem): Promise<void> {
  restoreFocusAfterLeave.value = shouldRestoreFocus()
  if (kind === 'accept') await decisions.accept(item)
  else await decisions.sendBack(item)
}

function onBeforeLeave(element: Element): void {
  if (!(element instanceof HTMLElement)) return
  const key = element.dataset.claimKey
  const outcome = key ? decisions.consumeOutcome(key) : null
  if (outcome) element.dataset.outcome = outcome
  element.setAttribute('inert', '')
  element.style.top = `${element.offsetTop}px`
  element.style.left = `${element.offsetLeft}px`
  element.style.width = `${element.offsetWidth}px`
}

useReviewKeys({
  next: () => move(1),
  previous: () => move(-1),
  accept: () => current.value && void decide('accept', current.value),
  'send-back': () => current.value && void decide('send-back', current.value)
})

// One watcher decides the key in the URL: the item that left is followed by the next, and a missing
// or stale key opens the first. Two watchers would race over the same replace.
watch(
  [items, isLoading, keyInUrl],
  ([now, loading, key], previous) => {
    if (loading) return
    if (key === null) {
      if (!waitingForPick.value) show(now[0]?.key ?? null)
      return
    }
    waitingForPick.value = false
    const left = !now.some((item) => item.key === key)
    if (left && !preferences.reviewAutoAdvance) {
      waitingForPick.value = true
      show(null)
      if (restoreFocusAfterLeave.value) void nextTick(focusNextClaim)
      return
    }
    const target = keyAfterLeaving(previous?.[0] ?? now, now, key)
    if (target !== key) {
      show(target)
      if (restoreFocusAfterLeave.value) void nextTick(focusNextClaim)
    }
  },
  { immediate: true }
)
</script>

<template>
  <div ref="pageRoot" class="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto" data-testid="review-page">
    <p class="sr-only" role="status" aria-live="polite" data-testid="review-announcement">{{ announcement }}</p>
    <div v-if="isLoading" class="px-6 pt-6" aria-hidden="true">
      <div class="skeleton h-7 w-40 rounded-control" />
    </div>
    <Transition v-else name="route-pane" @leave="(_element, done) => done()">
      <ReviewEmpty v-if="items.length === 0 && knowledgeChanges.total === 0" key="empty" />
      <div v-else key="feed" class="page-column mx-auto w-full max-w-[1320px] pb-24 pt-5">
        <header class="flex min-h-10 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 class="text-heading font-medium tracking-[-0.01em] text-text">Review</h1>
          <span class="text-small text-text-subtle"><span data-testid="review-count">{{ items.length }}</span> waiting</span>
          <span v-if="items.length" class="text-small text-text-subtle">Longest waiting first</span>
          <ul v-if="items.length" class="ml-auto flex items-center gap-4 text-small text-text-subtle" aria-label="Keyboard shortcuts">
            <li class="inline-flex items-center gap-1.5"><kbd>J</kbd><kbd>K</kbd> move</li>
            <li class="inline-flex items-center gap-1.5"><kbd>A</kbd> accept</li>
            <li class="inline-flex items-center gap-1.5"><kbd>S</kbd> send back</li>
          </ul>
        </header>
        <TransitionGroup
          v-if="items.length"
          tag="section"
          name="review-claim"
          class="relative mt-3 flex flex-col gap-2"
          aria-label="Waiting for review"
          data-testid="review-list"
          @before-leave="onBeforeLeave"
        >
          <ReviewClaimCard
            v-for="item in items"
            :key="item.key"
            :item="item"
            :open="current?.key === item.key"
            :deciding="decisions.pendingOf(item.key)"
            @open="show(item.key)"
            @accept="decide('accept', item)"
            @send-back="decide('send-back', item)"
          />
        </TransitionGroup>
        <p v-else class="mt-3 rounded-card border border-border bg-surface px-5 py-10 text-center text-body text-text-muted" data-testid="review-no-claim">
          No claim waits for you.
        </p>
        <KnowledgeReviewGroup :claims-waiting="items.length > 0" />
      </div>
    </Transition>
  </div>
</template>
