<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import SubNav, { type SubNavItem } from '@/components/ui/SubNav.vue'
import KnowledgeReviewGroup from '@/features/knowledge/components/KnowledgeReviewGroup.vue'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import ReviewClaimsPane from '@/features/review/components/ReviewClaimsPane.vue'
import { useConsoleStore } from '@/stores/console.store'

type ReviewTab = 'claims' | 'knowledge'

/**
 * Review shell for `/review/:key?` (Claims) and `/review/knowledge` (Knowledge): one sticky header
 * and route-backed `SubNav`, delegating shortcuts and URL syncing to the active pane.
 */
const store = useConsoleStore()
const route = useRoute()
const { reviewQueue, isLoading } = storeToRefs(store)
const knowledgeChanges = useKnowledgeChangesStore()

const claimsPane = ref<InstanceType<typeof ReviewClaimsPane> | null>(null)
const activeTab = computed<ReviewTab>(() => (route.name === 'review-knowledge' ? 'knowledge' : 'claims'))
const totalWaiting = computed(() => reviewQueue.value.length + knowledgeChanges.total)
const tabItems = computed<readonly SubNavItem<ReviewTab>[]>(() => [
  { id: 'claims', label: 'Claims', count: reviewQueue.value.length, to: '/review' },
  { id: 'knowledge', label: 'Knowledge', count: knowledgeChanges.total, to: '/review/knowledge' }
])
</script>

<template>
  <div class="page-scroll flex min-h-0 min-w-0 flex-1 flex-col" data-testid="review-page">
    <div v-if="isLoading" class="page-column mx-auto w-full max-w-[1320px] pt-6" aria-hidden="true">
      <div class="skeleton h-7 w-40 rounded-control" />
    </div>
    <main v-else class="page-column mx-auto flex min-h-full w-full max-w-[1320px] flex-col pb-16">
      <header class="sticky top-0 z-10 bg-canvas pt-5">
        <div class="mb-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 class="text-heading font-semibold text-text">Review</h1>
          <span v-if="totalWaiting" class="text-small text-text-muted">
            <span class="font-mono tabular-nums text-text" data-testid="review-count">{{ totalWaiting }}</span> waiting
          </span>
        </div>

        <SubNav :model-value="activeTab" :items="tabItems" label="Review sections">
          <template v-if="activeTab === 'claims' && reviewQueue.length" #trailing>
            <AppButton size="sm" :disabled="!claimsPane?.canGoPrevious" aria-keyshortcuts="K" @click="claimsPane?.move(-1)">
              Previous <kbd class="font-mono text-micro">K</kbd>
            </AppButton>
            <AppButton size="sm" :disabled="!claimsPane?.canGoNext" aria-keyshortcuts="J" data-testid="review-next" @click="claimsPane?.move(1)">
              Next <kbd class="font-mono text-micro">J</kbd>
            </AppButton>
          </template>
        </SubNav>
      </header>

      <Transition name="route-pane" @leave="(_element, done) => done()">
        <ReviewClaimsPane v-if="activeTab === 'claims'" ref="claimsPane" key="claims" />
        <KnowledgeReviewGroup v-else key="knowledge" :claims-waiting="false" />
      </Transition>
    </main>
  </div>
</template>
