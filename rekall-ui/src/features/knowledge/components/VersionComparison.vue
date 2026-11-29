<script setup lang="ts">
import { computed } from 'vue'
import { comparedLines, type ComparedLine } from '@/features/knowledge/lib/comparison'

/** Two texts line by line: side by side in a wide pane, one marked column in a narrow one. */
const props = defineProps<{ before: string; after: string; beforeTitle: string; afterTitle: string }>()

const SIGN: Readonly<Record<ComparedLine['kind'], string>> = { same: '  ', removed: '− ', added: '+ ' }

const lines = computed(() => comparedLines(props.before, props.after))
const sides = computed(() => [
  { title: props.beforeTitle, rows: lines.value.map((line) => ({ text: line.before, kind: line.kind })) },
  { title: props.afterTitle, rows: lines.value.map((line) => ({ text: line.after, kind: line.kind })) }
])

function tone(kind: ComparedLine['kind'], text: string | null): string {
  if (text === null) return 'bg-surface'
  if (kind === 'removed') return 'bg-danger-soft text-text'
  return kind === 'added' ? 'bg-safe-soft text-text' : 'text-text-muted'
}
</script>

<template>
  <div class="overflow-hidden rounded-control border border-border bg-canvas" data-testid="version-comparison">
    <div class="hidden grid-cols-2 divide-x divide-border @[680px]:grid">
      <section v-for="side in sides" :key="side.title" class="min-w-0" :aria-label="side.title">
        <h4 class="border-b border-border px-3 py-1.5 text-caption font-semibold text-text-subtle">{{ side.title }}</h4>
        <div
          v-for="(row, index) in side.rows"
          :key="index"
          class="min-h-5 whitespace-pre-wrap px-3 py-px font-mono text-caption leading-relaxed [overflow-wrap:anywhere]"
          :class="tone(row.kind, row.text)"
          :data-testid="row.text === null ? undefined : `compared-${row.kind}`"
        >{{ row.text }}</div>
      </section>
    </div>
    <section class="@[680px]:hidden" :aria-label="`${beforeTitle} against ${afterTitle}`">
      <h4 class="border-b border-border px-3 py-1.5 text-caption font-semibold text-text-subtle">Removed lines are marked −, added lines +</h4>
      <div
        v-for="(line, index) in lines"
        :key="index"
        class="min-h-5 whitespace-pre-wrap px-3 py-px font-mono text-caption leading-relaxed [overflow-wrap:anywhere]"
        :class="tone(line.kind, line.before ?? line.after)"
      >{{ SIGN[line.kind] }}{{ line.before ?? line.after }}</div>
    </section>
  </div>
</template>
