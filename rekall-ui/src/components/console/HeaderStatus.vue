<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { storeToRefs } from 'pinia'
import AccountUsageMeter from '@/components/console/AccountUsageMeter.vue'
import { useAccountUsageReading } from '@/composables/useAccountUsageReading'
import { useNow } from '@/composables/useNow'
import { fetchAntigravityAccountUsage } from '@/features/antigravity/lib/antigravity-account-usage'
import { useAntigravityStore } from '@/features/antigravity/store/antigravity.store'
import { fetchClaudeAccountUsage } from '@/features/claude/lib/claude-account-usage'
import { fetchCodexAccountUsage } from '@/features/codex/lib/codex-account-usage'
import RunQueuePanel from '@/features/queue/components/RunQueuePanel.vue'
import { useRunQueueStore } from '@/features/queue/store/runQueue.store'
import QueueBeacon from '@/features/queue/components/QueueBeacon.vue'
import ReviewQueueButton from '@/features/catalog/components/ReviewQueueButton.vue'
import KnowledgeCountSegment from '@/features/knowledge/components/KnowledgeCountSegment.vue'
import { useConsoleStore } from '@/stores/console.store'

const { reviewQueue } = storeToRefs(useConsoleStore())
const antigravityStore = useAntigravityStore()
const queue = useRunQueueStore()
const now = useNow(15_000)
const claude = useAccountUsageReading(now, fetchClaudeAccountUsage)
const codex = useAccountUsageReading(now, fetchCodexAccountUsage)
const antigravity = useAccountUsageReading(now, fetchAntigravityAccountUsage)
const { available: codexInstalled } = codex
const antigravityInstalled = computed(
  () =>
    antigravity.available.value ||
    (antigravity.usage.value === null &&
      antigravityStore.setup !== null &&
      antigravityStore.setup.status !== 'CLI_MISSING')
)

onMounted(() => void queue.load().catch(() => undefined))
onUnmounted(queue.closePanel)
</script>

<template>
  <AccountUsageMeter provider="CLAUDE" :reading="claude" :show-provider="codexInstalled || antigravityInstalled" />
  <template v-if="codexInstalled">
    <span class="h-4 w-px bg-border" aria-hidden="true" />
    <AccountUsageMeter provider="CODEX" :reading="codex" show-provider />
  </template>
  <template v-if="antigravityInstalled">
    <span class="h-4 w-px bg-border" aria-hidden="true" />
    <AccountUsageMeter provider="ANTIGRAVITY" :reading="antigravity" show-provider />
  </template>
  <span class="h-4 w-px bg-border" aria-hidden="true" />
  <QueueBeacon />
  <template v-if="reviewQueue.length">
    <span class="h-4 w-px bg-border" aria-hidden="true" />
    <ReviewQueueButton />
  </template>
  <KnowledgeCountSegment />

  <Teleport to="body">
    <Transition name="dialog">
      <RunQueuePanel v-if="queue.panelOpen" @close="queue.closePanel()" />
    </Transition>
  </Teleport>
</template>
