<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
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

const overflowOpen = ref(false)
const overflowHost = ref<HTMLElement | null>(null)

function providerSummary(name: string, reading: ReturnType<typeof useAccountUsageReading>): string {
  const primary = reading.usage.value?.primary
  if (reading.state.value === 'ok' && primary) return `${name} ${Math.round(primary.percent)}%`
  if (reading.state.value === 'reading') return `${name} checking`
  return `${name} unavailable`
}

const secondarySummaries = computed(() => {
  const parts: string[] = []
  if (codexInstalled.value) parts.push(providerSummary('Codex', codex))
  if (antigravityInstalled.value) parts.push(providerSummary('Antigravity', antigravity))
  return parts
})

const secondaryCount = computed(() => secondarySummaries.value.length)
const overflowTitle = computed(() => secondarySummaries.value.join(' · '))
const overflowLabel = computed(
  () =>
    `${secondaryCount.value} more provider usage ${secondaryCount.value === 1 ? 'dial' : 'dials'}: ${secondarySummaries.value.join(', ')}`
)

function onOverflowFocusOut(event: FocusEvent): void {
  const host = overflowHost.value
  if (host) {
    const inside = event.relatedTarget instanceof Node && host.contains(event.relatedTarget)
    if (inside || host.matches(':hover')) return
  }
  overflowOpen.value = false
}

onMounted(() => void queue.load().catch(() => undefined))
onUnmounted(queue.closePanel)
</script>

<template>
  <AccountUsageMeter provider="CLAUDE" :reading="claude" />
  <template v-if="codexInstalled">
    <span class="usage-secondary-sep h-4 w-px bg-border" aria-hidden="true" />
    <AccountUsageMeter class="usage-secondary" provider="CODEX" :reading="codex" />
  </template>
  <template v-if="antigravityInstalled">
    <span class="usage-secondary-sep h-4 w-px bg-border" aria-hidden="true" />
    <AccountUsageMeter class="usage-secondary" provider="ANTIGRAVITY" :reading="antigravity" />
  </template>
  <div
    v-if="secondaryCount > 0"
    ref="overflowHost"
    class="dials-overflow-wrap relative"
    @focusout="onOverflowFocusOut"
    @keydown.esc.stop="overflowOpen = false"
  >
    <button
      type="button"
      class="dials-overflow-chip focus-ring items-center justify-center rounded-control bg-surface-raised px-1.5 font-mono text-micro text-text-muted hover:bg-surface-hover hover:text-text"
      :aria-label="overflowLabel"
      :title="overflowTitle"
      :aria-expanded="overflowOpen"
      data-testid="dials-overflow-chip"
      @click="overflowOpen = !overflowOpen"
    >
      +{{ secondaryCount }}
    </button>
    <Transition name="popover" @before-leave="(element) => element.setAttribute('inert', '')">
      <div
        v-if="overflowOpen"
        class="absolute right-0 top-full z-(--z-overlay) mt-2 flex items-center gap-1 rounded-card border border-border-strong bg-surface-raised p-1 shadow-lift"
        role="group"
        aria-label="More provider usage dials"
        data-testid="dials-overflow-popover"
      >
        <AccountUsageMeter v-if="codexInstalled" provider="CODEX" :reading="codex" />
        <span v-if="codexInstalled && antigravityInstalled" class="h-4 w-px bg-border" aria-hidden="true" />
        <AccountUsageMeter v-if="antigravityInstalled" provider="ANTIGRAVITY" :reading="antigravity" />
      </div>
    </Transition>
  </div>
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
