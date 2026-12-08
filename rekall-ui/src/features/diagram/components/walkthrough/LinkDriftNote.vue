<script setup lang="ts">
import { computed } from 'vue'
import { baseOf, spanLabel } from '@/features/diagram/lib/source-label'
import { toneOf } from '@/features/diagram/lib/link-drift'
import type { LinkDrift } from '@/features/diagram/model/diagram'

/** What became of the link of the step being read, said above its file in the words a developer acts on. */
const props = defineProps<{ drift: LinkDrift; since: string | null }>()

const tone = computed(() => toneOf(props.drift.kind))
const stored = computed(() => spanLabel(props.drift))
const at = computed(() => props.since ?? 'the recorded commit')

const message = computed(() => messageOf(props.drift))

function messageOf(drift: LinkDrift): string {
  const kind = drift.kind
  switch (kind.type) {
    case 'SHIFTED':
      return `Stored as ${stored.value} at ${at.value}. The same code is now at ${spanLabel({ ...drift, startLine: kind.startLine, endLine: kind.endLine })}, unchanged.`
    case 'MODIFIED':
      return `The code inside ${stored.value} changed since ${at.value}. Read this step against the code below; Reconcile rewrites it.`
    case 'SYMBOL_MISSING':
      return `${drift.symbol ?? 'The cited symbol'} is no longer inside ${stored.value}.`
    case 'OUT_OF_RANGE':
      return `The file has ${kind.totalLines} lines now; this step cites ${stored.value}.`
    case 'MISSING_FILE':
      return `${baseOf(drift.file)} is not in the project folder any more.`
    case 'FRESH':
      return ''
  }
}
</script>

<template>
  <p v-if="tone" class="link-note flex shrink-0 items-start gap-2.5 border-b border-border px-3 py-2 text-small leading-normal text-text-muted" :class="`is-${tone}`" role="note" data-testid="link-drift-note">
    <svg viewBox="0 0 16 16" class="mt-0.5 size-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5 14 13H2Z" /><path d="M8 6.5v3M8 11.3v.2" /></svg>
    <span>{{ message }}</span>
  </p>
</template>

<style scoped>
.link-note {
  background: var(--color-warn-soft);
}

.link-note svg {
  color: var(--color-warn);
}

.link-note.is-broken {
  background: var(--color-danger-soft);
}

.link-note.is-broken svg {
  color: var(--color-danger);
}
</style>
