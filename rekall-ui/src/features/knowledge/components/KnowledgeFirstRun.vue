<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import type { KnowledgeCoverage } from '@/features/knowledge/model/coverage'

/** What a knowledge base with no page says, and the ways to start it. */
const props = defineProps<{
  projectTitle: string
  coverage: KnowledgeCoverage | null
  scanning: boolean
  launching: boolean
  /** Why no session can be opened on the project, or `null` when one can. */
  sessionRefusal: string | null
}>()

const emit = defineEmits<{ scan: []; show: []; newPage: []; import: []; autoconfigure: [] }>()

const due = computed(() => props.coverage?.due ?? 0)
const heading = computed(() => {
  if (props.scanning) return 'Reading the worked tasks'
  const worked = props.coverage?.executed ?? 0
  if (due.value > 0) return `${props.projectTitle} has ${worked} worked ${worked === 1 ? 'task' : 'tasks'} and no knowledge yet`
  return worked > 0 ? `${props.projectTitle} has no pages yet` : `${props.projectTitle} has no knowledge yet`
})
const explanation = computed(() => {
  if (props.scanning) return 'Proposals appear in Waiting changes as the session reads. If it stops half way, the next scan reads only the rest.'
  if (due.value > 0) return 'What those tasks learned is still inside them. A scan reads them a few at a time and proposes pages and addresses. Nothing is written until you accept it.'
  if ((props.coverage?.executed ?? 0) > 0) return 'Every worked task has been read. Write a page, or import one.'
  return 'Write a page, import one, or have a session learn how the project takes a contribution.'
})
</script>

<template>
  <div class="flex h-full min-h-0 flex-col overflow-y-auto rounded-card border border-border bg-surface shadow-[var(--shadow-raised)]" data-testid="knowledge-first-run">
    <div class="m-auto grid max-w-[560px] justify-items-start gap-3.5 p-8">
      <h2 class="text-balance text-heading font-medium text-text">{{ heading }}</h2>
      <p class="max-w-[60ch] text-body leading-relaxed text-text-muted">{{ explanation }}</p>
      <dl class="grid w-full grid-cols-[150px_minmax(0,1fr)] gap-x-4 gap-y-2 border-y border-border py-3.5 text-small">
        <dt class="text-text">Pages by area</dt>
        <dd class="text-text-muted">Application principles, behaviour, rules and high-level design.</dd>
        <dt class="text-text">Where to find it</dt>
        <dd class="text-text-muted">The dashboards, clusters, pipelines and commands those tasks named.</dd>
      </dl>
      <div class="flex flex-wrap items-center gap-2">
        <AppButton v-if="scanning" variant="primary" data-testid="first-run-show" @click="emit('show')">Show session</AppButton>
        <AppButton v-else-if="due > 0" variant="primary" :disabled="sessionRefusal !== null || launching" data-testid="first-run-scan" @click="emit('scan')">
          Scan {{ due }} {{ due === 1 ? 'task' : 'tasks' }}
        </AppButton>
        <AppButton data-testid="first-run-new" @click="emit('newPage')">New page</AppButton>
        <AppButton data-testid="first-run-import" @click="emit('import')">Import a file</AppButton>
        <AppButton variant="ghost" :disabled="sessionRefusal !== null || launching" data-testid="first-run-autoconfigure" @click="emit('autoconfigure')">
          Autoconfigure
        </AppButton>
      </div>
      <p v-if="sessionRefusal" class="text-caption text-warn">{{ sessionRefusal }}</p>
    </div>
  </div>
</template>
