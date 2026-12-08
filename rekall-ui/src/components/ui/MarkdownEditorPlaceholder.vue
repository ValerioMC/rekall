<script setup lang="ts">
/**
 * Holds a markdown pane's place while the editor's chunk downloads. It receives the editor's own
 * attributes, so writing keeps the surface and height the editor will have; reading is sized by its text.
 */
defineOptions({ inheritAttrs: false })

withDefaults(defineProps<{ readonly?: boolean; height?: string }>(), { readonly: false, height: '420px' })
</script>

<template>
  <div v-if="readonly" :class="$attrs.class" aria-busy="true" data-testid="markdown-editor-placeholder" />
  <div
    v-else
    class="rounded-control border border-border bg-canvas"
    :class="$attrs.class"
    :style="{ height }"
    aria-busy="true"
    data-testid="markdown-editor-placeholder"
  />
</template>
