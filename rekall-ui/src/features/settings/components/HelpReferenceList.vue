<script setup lang="ts">
import HelpCopyButton from '@/features/settings/components/HelpCopyButton.vue'
import type { HelpReference } from '@/features/settings/model/help-context'

defineProps<{ references: readonly HelpReference[] }>()
</script>

<template>
  <div class="flex max-w-[48rem] flex-col gap-2">
    <p class="text-small text-text-muted">Replace the sample values in these examples with the names, labels, codes or titles in your project.</p>
    <dl class="@container/references divide-y divide-border border-y border-border">
      <div
        v-for="reference in references"
        :key="reference.label"
        class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 px-2 py-3 @min-[35rem]/references:grid-cols-[minmax(12rem,1fr)_minmax(0,1.8fr)_auto] @min-[35rem]/references:items-center"
      >
        <dt class="flex min-w-0 flex-col gap-1">
          <span class="text-small font-medium text-text">{{ reference.label }}</span>
          <code class="font-mono text-small break-all text-anchor">{{ reference.example }}</code>
        </dt>
        <dd class="col-span-2 row-start-2 text-body text-text-muted @min-[35rem]/references:col-span-1 @min-[35rem]/references:row-start-auto">
          {{ reference.description }}
        </dd>
        <dd class="col-start-2 row-start-1 @min-[35rem]/references:col-start-3">
          <HelpCopyButton :text="reference.example" :label="`Copy ${reference.label.toLowerCase()} reference`" />
        </dd>
      </div>
    </dl>
  </div>
</template>
