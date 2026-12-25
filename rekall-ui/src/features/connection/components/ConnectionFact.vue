<script setup lang="ts">
defineProps<{ term: string; mono?: boolean }>()
</script>

<template>
  <div class="grid min-h-10 grid-cols-[148px_minmax(0,1fr)_auto] items-center gap-x-4 border-b border-border py-1.5">
    <dt class="text-small text-text-subtle">{{ term }}</dt>
    <dd
      class="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-text wrap-anywhere"
      :class="[mono ? 'font-mono text-caption' : 'text-small', !$slots.actions && 'col-span-2']"
    >
      <slot />
    </dd>
    <dd v-if="$slots.actions" class="flex items-center gap-1"><slot name="actions" /></dd>
    <dd v-if="$slots.below" class="col-span-3 pb-1.5 pt-2.5"><slot name="below" /></dd>
  </div>
</template>
