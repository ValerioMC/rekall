<script setup lang="ts">
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
</script>

<template>
  <p class="thread-arrive flex items-start gap-2.5 text-small text-text" role="alert">
    <TalkGlyph name="problem" class="mt-0.5 text-danger" />
    <span class="min-w-0 wrap-anywhere"><slot /></span>
  </p>
</template>
