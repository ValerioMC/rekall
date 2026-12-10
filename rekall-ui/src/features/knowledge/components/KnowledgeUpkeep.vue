<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import type { KnowledgeCoverage } from '@/features/knowledge/model/coverage'

/** The foot of the rail: how many worked tasks are read into the knowledge base, scanning the rest and restructuring it. */
const props = defineProps<{
  coverage: KnowledgeCoverage | null
  scanning: boolean
  launching: boolean
  /** Why no session can be opened on the project, or `null` when one can. */
  sessionRefusal: string | null
  hasPages: boolean
}>()

const emit = defineEmits<{ scan: []; show: []; restructure: [] }>()

const line = computed(() => {
  const coverage = props.coverage
  if (!coverage) return null
  const read = `${coverage.covered} of ${coverage.executed} ${coverage.executed === 1 ? 'task' : 'tasks'} read`
  if (props.scanning) return `Scanning, ${read}`
  if (coverage.executed === 0) return 'No worked tasks yet'
  if (coverage.due > 0) return read
  return coverage.executed === 1 ? 'The one worked task is read' : `All ${coverage.executed} worked tasks read`
})
const share = computed(() => (props.coverage?.executed ? props.coverage.covered / props.coverage.executed : 0))
const fill = computed(() => {
  if (props.scanning) return 'tube-gold'
  return props.coverage?.executed && props.coverage.due === 0 ? 'tube-safe' : 'bg-text-muted'
})
const scanRefusal = computed(() => {
  if (props.sessionRefusal) return props.sessionRefusal
  if (!props.coverage) return 'Counting the worked tasks'
  if (props.coverage.executed === 0) return 'No task has been worked yet'
  return props.coverage.due === 0 ? 'Every worked task has been read' : null
})
const restructureRefusal = computed(() => props.sessionRefusal ?? (props.hasPages ? null : 'There is nothing to restructure yet'))
</script>

<template>
  <div class="flex shrink-0 flex-col gap-2 border-t border-border px-2.5 pt-3" data-testid="knowledge-upkeep">
    <template v-if="line && coverage">
      <p class="flex items-center gap-2 text-small tabular-nums text-text-muted" data-testid="coverage-line">
        <span v-if="scanning" class="size-2 shrink-0 animate-pulse rounded-full bg-session" aria-hidden="true" />
        {{ line }}
      </p>
      <div
        class="trough h-1.5 overflow-hidden rounded-full"
        role="progressbar"
        aria-label="Tasks read into the knowledge base"
        aria-valuemin="0"
        :aria-valuemax="coverage.executed"
        :aria-valuenow="coverage.covered"
      >
        <div class="h-full rounded-full transition-[width] duration-(--motion-move) ease-out" :class="fill" :style="{ width: `${share * 100}%` }" />
      </div>
    </template>
    <div class="grid grid-cols-2 gap-1.5">
      <AppButton v-if="scanning" size="sm" data-testid="show-scan-session" @click="emit('show')">Show session</AppButton>
      <span v-else class="grid" :title="scanRefusal ?? 'A session reads the unread tasks and distils their durable principles, behaviour and high-level design'">
        <AppButton size="sm" :disabled="scanRefusal !== null || launching" data-testid="scan-tasks" @click="emit('scan')">
          <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M2.5 5V2.5H5M11 2.5h2.5V5M13.5 11v2.5H11M5 13.5H2.5V11M5 8h6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          Scan tasks
        </AppButton>
      </span>
      <span class="grid" :title="restructureRefusal ?? 'A session checks every page against the code and proposes merges, moves, removals and rewrites of implementation clutter into functional principles and behaviour'">
        <AppButton size="sm" :disabled="restructureRefusal !== null || launching" data-testid="restructure" @click="emit('restructure')">
          <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M2.5 4.5h7M2.5 8h11M2.5 11.5h5M11.5 3l2 1.5-2 1.5M9.5 10l2 1.5-2 1.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          Restructure
        </AppButton>
      </span>
    </div>
    <p v-if="sessionRefusal" class="text-caption text-text-muted" data-testid="session-refusal">{{ sessionRefusal }}</p>
  </div>
</template>
