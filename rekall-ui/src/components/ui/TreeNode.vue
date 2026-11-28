<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { RouteLocationRaw } from 'vue-router'

/** One address of a tree: a link as wide as its column, raised while its address is the one in view. */
withDefaults(defineProps<{ to: RouteLocationRaw; selected: boolean; depth?: 'top' | 'sub' | 'leaf' }>(), { depth: 'top' })

const INDENT = { top: 'h-(--spacing-control) pl-2.5 text-text', sub: 'h-[30px] pl-8', leaf: 'h-[30px] pl-14' } as const
</script>

<template>
  <RouterLink
    :to="to"
    class="focus-ring flex w-full min-w-0 items-center gap-2 rounded-control pr-2.5 text-body transition-colors duration-(--motion-quick)"
    :class="[INDENT[depth], selected ? 'bg-surface-raised text-text' : ['hover:bg-surface hover:text-text', depth !== 'top' && 'text-text-muted']]"
    :aria-current="selected ? 'page' : undefined"
  >
    <slot />
  </RouterLink>
</template>
