<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import TokenTrendPanel from '@/features/tokens/components/TokenTrendPanel.vue'
import { identityHue } from '@/common/identity'
import { describeTokens, formatTokens } from '@/common/format/token-count'
import { useTokenUsageStore } from '@/features/tokens/store/tokenUsage.store'
import type { Task } from '@/features/catalog/model/catalog'

const props = defineProps<{ task: Task }>()
const tokenUsage = useTokenUsageStore()
const taskIds = computed(() => [props.task.id])
const totals = computed(() => tokenUsage.ofTask(props.task.id))
const providers = computed(() => tokenUsage.providersOfTask(props.task.id))
const color = computed(() => identityHue(props.task.projectId).base)
const expanded = ref(false)
const disclosure = useTemplateRef<HTMLDetailsElement>('disclosure')
const summary = useTemplateRef<HTMLElement>('summary')

watch(() => props.task.id, () => { expanded.value = false })

function updateExpanded(): void {
  expanded.value = disclosure.value?.open ?? false
}

function closeOutput(event: KeyboardEvent): void {
  if (!expanded.value) return
  event.preventDefault()
  event.stopPropagation()
  expanded.value = false
  summary.value?.focus()
}
</script>

<template>
  <details
    ref="disclosure"
    :open="expanded"
    class="group mt-3 border-t border-border pt-1.5"
    @toggle="updateExpanded"
    @keydown.esc="closeOutput"
  >
    <summary
      ref="summary"
      class="focus-ring grid min-h-8 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-2 rounded-control px-1.5 py-1.5 text-caption text-text-muted hover:bg-surface-raised hover:text-text group-open:bg-surface-raised group-open:text-text [&::-webkit-details-marker]:hidden"
      data-testid="generated-output"
    >
      <span>Generated so far</span>
      <span
        v-if="providers.length"
        class="inline-flex items-baseline gap-1 whitespace-nowrap"
        :title="describeTokens(totals)"
      >
        <span class="font-mono text-title leading-tight font-medium tabular-nums text-text" data-testid="generated-output-count">
          {{ formatTokens(totals.generated) }}
        </span>{{ ' ' }}<span class="text-text-subtle">tokens</span>
      </span>
      <span v-else class="font-mono text-text-subtle" title="No token usage reported" data-testid="generated-output-count">
        <span aria-hidden="true">—</span><span class="sr-only">No token usage reported</span>
      </span>
      <span class="size-1.5 self-center rotate-45 border-r border-b border-text-subtle group-open:rotate-225" aria-hidden="true" />
    </summary>
    <TokenTrendPanel
      v-if="expanded"
      :task-ids="taskIds"
      :days="tokenUsage.days"
      :totals="totals"
      :providers="providers"
      :color="color"
      subject="task"
      compact
    />
  </details>
</template>
