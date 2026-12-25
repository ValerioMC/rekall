<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import { relativeTime } from '@/common/format/relative-time'
import { formatCount } from '@/features/principles/lib/principle-copy'

withDefaults(defineProps<{ title: string; bodyMarkdown: string; tags: readonly string[]; updatedAt?: string | null }>(), {
  updatedAt: null
})

const emit = defineEmits<{ edit: []; delete: [] }>()
</script>

<template>
  <article class="min-w-0 rounded-card border border-border bg-surface" :aria-label="title">
    <header class="flex flex-wrap items-start gap-2.5 border-b border-border px-5 py-4">
      <div class="min-w-0 flex-[1_1_280px]">
        <h2 class="text-heading font-medium tracking-[-0.015em] text-text" data-testid="principle-heading">{{ title }}</h2>
        <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-small">
          <span v-for="tag in tags" :key="tag" class="rounded-key border border-border-strong px-2 text-text" data-testid="principle-tag">{{ tag }}</span>
          <span class="text-text-subtle">{{ formatCount(bodyMarkdown.length) }} characters<template v-if="updatedAt">, edited {{ relativeTime(updatedAt) }}</template></span>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <slot name="actions" />
        <AppButton variant="danger-quiet" data-testid="principle-delete" @click="emit('delete')">
          <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />
          </svg>
          Delete
        </AppButton>
        <AppButton variant="primary" data-testid="principle-edit" @click="emit('edit')">
          <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3" />
          </svg>
          Edit
        </AppButton>
      </div>
    </header>
    <div class="max-w-[76ch] px-5 py-4">
      <p v-if="bodyMarkdown.trim() === ''" class="text-text-subtle">No text yet. The title is the whole rule.</p>
      <AppMarkdownEditor v-else :model-value="bodyMarkdown" readonly bare />
    </div>
  </article>
</template>
