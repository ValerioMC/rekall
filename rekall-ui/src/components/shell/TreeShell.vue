<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ConsoleHeader from '@/components/console/ConsoleHeader.vue'
import { useConsoleLiveUpdates } from '@/composables/useConsoleLiveUpdates'

/** The console header over a tree that says what can be looked at and a pane that shows it. A new address starts the pane at its top. */
withDefaults(defineProps<{ treeLabel: string; anchor?: string }>(), { anchor: '' })

const route = useRoute()
const pane = ref<HTMLElement | null>(null)

useConsoleLiveUpdates()

watch(
  () => route.fullPath,
  () => {
    if (pane.value) pane.value.scrollTop = 0
  }
)
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col bg-canvas">
    <ConsoleHeader :anchor="anchor" />
    <div class="grid min-h-0 flex-1 grid-cols-[248px_minmax(0,1fr)] min-[1280px]:grid-cols-[296px_minmax(0,1fr)]">
      <nav class="flex min-h-0 flex-col border-r border-border pb-16" :aria-label="treeLabel" data-testid="tree">
        <div v-if="$slots['tree-top']" class="px-2 pb-2 pt-3">
          <slot name="tree-top" />
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          <slot name="tree" />
        </div>
        <div v-if="$slots['tree-foot']" class="flex gap-1 border-t border-border p-2">
          <slot name="tree-foot" />
        </div>
      </nav>
      <main ref="pane" class="@container page-scroll min-h-0 min-w-0">
        <slot />
      </main>
    </div>
  </div>
</template>
