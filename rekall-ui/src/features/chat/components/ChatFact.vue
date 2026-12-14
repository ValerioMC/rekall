<script setup lang="ts">
/** One fact about a session: a labelled row in the column, inline in the task header. */
defineProps<{ label: string; inlineLabel?: boolean }>()
</script>

<template>
  <div class="flex min-w-0 max-w-full items-center gap-1.5 @min-[1060px]/project-chat:block @min-[1060px]/project-chat:border-b @min-[1060px]/project-chat:border-border @min-[1060px]/project-chat:py-3 @min-[1060px]/project-chat:last:border-b-0">
    <dt
      :class="!inlineLabel && 'sr-only'"
      class="@min-[1060px]/project-chat:not-sr-only @min-[1060px]/project-chat:mb-1.5 @min-[1060px]/project-chat:text-caption @min-[1060px]/project-chat:text-text-subtle"
    >
      {{ label }}
    </dt>
    <dd class="flex min-w-0 flex-wrap items-center gap-1.5">
      <slot />
    </dd>
  </div>
</template>
