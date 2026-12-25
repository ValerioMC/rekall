<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
    <span class="grid size-[18px] shrink-0 place-items-center rounded-key border border-border-strong bg-surface-hover text-micro font-semibold text-text" aria-hidden="true">
      {{ title.charAt(0).toUpperCase() }}
    </span>
    {{ title }}
  </span>
</template>
