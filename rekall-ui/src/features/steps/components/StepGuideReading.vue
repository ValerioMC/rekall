<script setup lang="ts">
import { computed, useId } from 'vue'
import { countChecks, splitGuide } from '@/features/steps/lib/split-guide'

/**
 * A guide read by its parts: the idea as a lead, the checks as a numbered list under it, then the
 * rest of the text. A guide without the two lead-ins is read whole, as one markdown text. The
 * markdown itself is drawn by the parent through the slot, so this holds only the layout.
 */
const props = defineProps<{ markdown: string; testId: string }>()

defineSlots<{ default(props: { text: string; testId: string }): unknown }>()

const checksHeadingId = useId()
const parts = computed(() => splitGuide(props.markdown))
const hasLeadIns = computed(() => parts.value.idea !== null || parts.value.checks !== null)
const checkCount = computed(() => (parts.value.checks === null ? 0 : countChecks(parts.value.checks)))
</script>

<template>
  <div v-if="!hasLeadIns" data-testid="guide-whole">
    <slot :text="markdown" :test-id="testId" />
  </div>

  <div v-else class="flex flex-col gap-6" data-testid="guide-reading">
    <div v-if="parts.idea" class="guide-idea max-w-2xl" data-testid="guide-idea">
      <slot :text="parts.idea" :test-id="`${testId}-idea`" />
    </div>

    <section v-if="parts.checks" class="guide-checks max-w-3xl" :aria-labelledby="checksHeadingId" data-testid="guide-checks">
      <h3 :id="checksHeadingId" class="mb-1 flex items-center gap-2.5 text-small font-semibold text-text-muted">
        What to check
        <span class="h-px flex-1 bg-border" aria-hidden="true" />
        <span v-if="checkCount" class="font-mono text-caption font-normal tabular-nums text-text-subtle">{{ checkCount }}</span>
      </h3>
      <slot :text="parts.checks" :test-id="`${testId}-checks`" />
    </section>

    <div v-if="parts.body" class="guide-body" data-testid="guide-body">
      <slot :text="parts.body" :test-id="`${testId}-body`" />
    </div>
  </div>
</template>

<style scoped>
.guide-idea :deep(.md-editor-preview) {
  font-size: var(--text-title) !important;
  font-weight: 600;
  line-height: 1.5 !important;
  letter-spacing: -0.005em;
  color: var(--color-text);
}

.guide-idea :deep(.md-editor-preview) p {
  margin: 0;
  color: inherit;
}

.guide-checks :deep(.md-editor-preview) > :is(ul, ol) {
  counter-reset: check;
  margin: 0;
  padding: 0;
  list-style: none;
}

.guide-checks :deep(.md-editor-preview) > :is(ul, ol) > li {
  counter-increment: check;
  position: relative;
  min-height: 2.25rem;
  margin: 0;
  padding: 0.5rem 0 0.5rem 1.75rem;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text);
  line-height: 1.5;
}

.guide-checks :deep(.md-editor-preview) > :is(ul, ol) > li:last-child {
  border-bottom: none;
}

.guide-checks :deep(.md-editor-preview) > :is(ul, ol) > li::before {
  content: counter(check);
  position: absolute;
  top: 0.625rem;
  left: 0;
  width: 1rem;
  height: auto;
  border-radius: 0;
  background: none;
  text-align: right;
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
  color: var(--color-text-subtle);
}

.guide-checks :deep(.md-editor-preview) li > p {
  margin: 0;
}

.guide-body :deep(.md-editor-preview) > :is(p, ul, ol, blockquote, h1, h2, h3, h4) {
  max-width: 44rem;
}
</style>
