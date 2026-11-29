<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import NavPageIcon from '@/components/console/NavPageIcon.vue'
import TreeNode from '@/components/ui/TreeNode.vue'

/** The head of the Time tree: the two things the page can look at, tracked hours and provider tokens. */
const route = useRoute()
const onTokens = computed(() => route.name === 'provider-report')
</script>

<template>
  <div class="flex flex-col gap-0.5 border-b border-border pb-2.5">
    <TreeNode to="/report" :selected="!onTokens" data-testid="time-hours-node">
      <NavPageIcon icon="time" :class="onTokens ? 'text-text-subtle' : 'text-accent-strong'" />
      <span class="flex-1 font-semibold">Hours</span>
    </TreeNode>
    <TreeNode to="/provider-report" :selected="onTokens" data-testid="time-tokens-node">
      <svg
        class="size-4 shrink-0"
        :class="onTokens ? 'text-accent-strong' : 'text-text-subtle'"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M3 4.2c0-1.1 2.2-2 5-2s5 .9 5 2-2.2 2-5 2-5-.9-5-2zv7.6c0 1.1 2.2 2 5 2s5-.9 5-2V4.2M3 8c0 1.1 2.2 2 5 2s5-.9 5-2" />
      </svg>
      <span class="flex-1 font-semibold">Provider tokens</span>
    </TreeNode>
  </div>
</template>
