<script setup lang="ts">
/** One setting of a panel: its name and what it does on the left, its control on the right. */
defineProps<{ label: string; hint?: string; labelFor?: string; tag?: string; disabled?: boolean; stacksWhenNarrow?: boolean }>()
</script>

<template>
  <div class="grid items-center gap-x-8 gap-y-2 border-b border-border px-5 py-3.5 last:border-b-0 min-[720px]:grid-cols-[minmax(160px,1fr)_minmax(220px,auto)]" :class="{ '@max-[44rem]:grid-cols-[minmax(0,1fr)]': stacksWhenNarrow }" data-testid="form-row">
    <div class="min-w-0">
      <div class="flex flex-wrap items-center gap-2 text-body font-medium" :class="disabled ? 'text-text-subtle' : 'text-text'">
        <label v-if="labelFor" :for="labelFor">{{ label }}</label>
        <p v-else>{{ label }}</p>
        <span v-if="tag" class="rounded-key px-1.5 text-micro leading-4.5 text-text-muted inset-ring inset-ring-border-strong" data-testid="form-row-tag">{{ tag }}</span>
      </div>
      <p v-if="hint" class="mt-0.5 text-small leading-relaxed text-text-subtle">{{ hint }}</p>
    </div>
    <div class="flex min-w-0 min-[720px]:justify-end" :class="{ '@max-[44rem]:justify-start': stacksWhenNarrow }">
      <slot />
    </div>
  </div>
</template>
