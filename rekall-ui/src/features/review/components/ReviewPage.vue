<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import ReviewClaimCard from '@/features/review/components/ReviewClaimCard.vue'
import ReviewEmpty from '@/features/review/components/ReviewEmpty.vue'
import KnowledgeReviewGroup from '@/features/knowledge/components/KnowledgeReviewGroup.vue'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useReviewDecisions, type ReviewDecisionKind } from '@/features/review/composables/useReviewDecisions'
import { useReviewEvidence } from '@/features/review/composables/useReviewEvidence'
import { useSendBackGuardStore } from '@/features/review/store/sendBackGuard.store'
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
const { reviewQueue, isLoading, tasks } = storeToRefs(store)
const knowledgeChanges = useKnowledgeChangesStore()
const sendBackGuard = useSendBackGuardStore()

const filter = ref('')
const taskById = computed(() => new Map(tasks.value.map((task) => [task.id, task])))
const items = computed(() => {
  const query = filter.value.trim().toLowerCase()
  if (!query) return reviewQueue.value
  return reviewQueue.value.filter((item) => {
    const task = taskById.value.get(item.taskId)
    return [task?.companyName, task?.projectTitle, item.taskTitle, item.stepTitle, item.anchor]
      .some((value) => value?.toLowerCase().includes(query))
  })
})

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
    if (!sendBackGuard.pending) restoreFocus()
  },
  onUndone(item) {
    announcement.value = `Restored ${item.stepTitle ?? item.taskTitle} to review`
    if (!items.value.some((candidate) => candidate.key === item.key)) filter.value = ''
    show(item.key, true)
  }
})
const { last, pending, undoing } = decisions
const currentIndex = computed(() => items.value.findIndex((item) => item.key === current.value?.key))
useReviewEvidence(items)

async function show(key: string | null, reveal = false): Promise<void> {
  const target = key === null ? { name: 'review' } : { name: 'review', params: { key } }
  await router.replace(target)
  if (reveal && key !== null) {
    await nextTick()
    titleOf(key)?.scrollIntoView?.({ block: 'nearest' })
  }
}

function move(by: 1 | -1): void {
  const at = currentIndex.value
  const target = items.value[at === -1 ? 0 : Math.min(items.value.length - 1, Math.max(0, at + by))]
  if (target) void show(target.key, true)
}

function shouldRestoreFocus(): boolean {
  const active = document.activeElement
  return active === null || active === document.body || Boolean(pageRoot.value?.contains(active))
}

function titleOf(key: string): HTMLElement | null | undefined {
  return pageRoot.value?.querySelector<HTMLElement>(
    `[data-claim-key="${CSS.escape(key)}"]:not([inert]) [data-testid="review-item-title"]`
  )
}

function focusNextClaim(): void {
  const root = pageRoot.value
  if (!root) return
  const active = document.activeElement
  const focusLost = active === null || active === document.body || !active.isConnected || Boolean(active.closest('[inert]'))
  if (!focusLost) return
  const targetKey = current.value?.key ?? items.value[0]?.key ?? null
  if (targetKey) {
    titleOf(targetKey)?.focus({ preventScroll: true })
    return
  }
  root.querySelector<HTMLElement>('[data-testid="review-empty"] a')?.focus({ preventScroll: true })
}

function restoreFocus(): void {
  if (!restoreFocusAfterLeave.value) return
  void nextTick(() => {
    restoreFocusAfterLeave.value = false
    focusNextClaim()
  })
}

watch(() => sendBackGuard.pending, (now, before) => {
  if (!now && before) restoreFocus()
}, { flush: 'post' })

async function decide(kind: ReviewDecisionKind, item: ReviewItem): Promise<void> {
  restoreFocusAfterLeave.value = shouldRestoreFocus()
  if (kind === 'accept') await decisions.accept(item)
  else decisions.sendBack(item)
}

function onBeforeLeave(element: Element): void {
  if (!(element instanceof HTMLElement)) return
  const key = element.dataset.claimKey
  const outcome = key ? decisions.pendingOf(key) : null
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
  'send-back': () => current.value && void decide('send-back', current.value),
  undo: () => void decisions.undoLast()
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
      void show(target, Boolean(restoreFocusAfterLeave.value))
      if (restoreFocusAfterLeave.value) void nextTick(focusNextClaim)
    }
  },
  { immediate: true }
)
</script>

<template>
  <div ref="pageRoot" class="page-scroll flex min-h-0 min-w-0 flex-1 flex-col" data-testid="review-page">
    <p class="sr-only" role="status" aria-live="polite" data-testid="review-announcement">{{ announcement }}</p>
    <div v-if="isLoading" class="page-column mx-auto w-full max-w-[1320px] pt-6" aria-hidden="true">
      <div class="skeleton h-7 w-40 rounded-control" />
    </div>
    <main v-else class="page-column mx-auto flex min-h-full w-full max-w-[1320px] flex-col pb-16">
      <header class="sticky top-0 z-10 space-y-3 border-b border-border bg-canvas pb-3 pt-5">
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 class="text-heading font-semibold text-text">Review</h1>
          <span class="text-small text-text-muted"><span class="font-mono tabular-nums" data-testid="review-count">{{ reviewQueue.length }}</span> waiting</span>
          <div v-if="reviewQueue.length" class="ml-auto flex flex-wrap items-center gap-2">
            <AppButton size="sm" :disabled="currentIndex <= 0" aria-keyshortcuts="K" @click="move(-1)">Previous <kbd class="font-mono text-micro">K</kbd></AppButton>
            <AppButton size="sm" :disabled="!items.length || currentIndex === items.length - 1" aria-keyshortcuts="J" data-testid="review-next" @click="move(1)">Next <kbd class="font-mono text-micro">J</kbd></AppButton>
          </div>
        </div>
        <div v-if="reviewQueue.length || last" class="flex flex-wrap items-center justify-between gap-2">
          <div v-if="reviewQueue.length" class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <input
              v-model="filter"
              aria-label="Filter reviews by company, project or task"
              type="search"
              placeholder="Filter by company, project or task"
              class="focus-ring h-8 w-64 max-w-full rounded-control border border-border-strong bg-surface px-2.5 text-small text-text"
              data-testid="review-filter"
            />
            <span class="text-caption text-text-muted">
              <template v-if="filter.trim()">{{ items.length }} matching · </template>Oldest first
            </span>
          </div>
          <div v-if="last" class="ml-auto flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-small text-text-muted" data-testid="review-last-decision">
            <span class="min-w-0 break-words">{{ last.kind === 'accept' ? 'Accepted' : 'Sent back' }} {{ last.item.stepTitle ?? last.item.taskTitle }}<template v-if="last.item.stepTitle"> · {{ last.item.taskTitle }}</template></span>
            <AppButton size="sm" :disabled="pending !== null || undoing" :loading="undoing" aria-keyshortcuts="U" data-testid="review-undo" @click="decisions.undoLast()">Undo <kbd class="font-mono text-micro">U</kbd></AppButton>
          </div>
        </div>
      </header>

      <TransitionGroup
        v-if="items.length"
        tag="section"
        name="review-claim"
        class="relative mt-3 shrink-0 overflow-hidden rounded-card border border-border"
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
          :blocked="pending !== null || undoing"
          @open="show(item.key)"
          @accept="decide('accept', item)"
          @send-back="decide('send-back', item)"
        />
      </TransitionGroup>
      <p v-else-if="reviewQueue.length" class="py-12 text-center text-body text-text-muted" data-testid="review-no-results">No reviews match your filter.</p>
      <p v-else-if="knowledgeChanges.total" class="py-8 text-center text-body text-text-muted" data-testid="review-no-claim">No claim waits for you.</p>
      <ReviewEmpty v-else />
      <KnowledgeReviewGroup :claims-waiting="reviewQueue.length > 0" />
    </main>
  </div>
</template>
