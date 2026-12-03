<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { RouteLocationRaw } from 'vue-router'

/** A tree address with others under it: the chevron folds them, the rest of the row is the link. */
defineProps<{ to: RouteLocationRaw; selected: boolean; open: boolean; name: string }>()

defineEmits<{ toggle: [] }>()
</script>

<template>
  <div>
    <div
      class="flex h-(--spacing-control) w-full items-center gap-1 rounded-control pl-1 pr-2.5 transition-colors duration-(--motion-quick)"
      :class="selected ? 'bg-surface-raised' : 'hover:bg-surface'"
    >
      <button
        type="button"
        class="focus-ring grid h-7 w-5 shrink-0 place-items-center rounded-key text-text-subtle hover:bg-surface-hover hover:text-text"
        :aria-expanded="open"
        :aria-label="`${open ? 'Fold' : 'Unfold'} ${name}`"
        data-testid="tree-twist"
        @click="$emit('toggle')"
      >
        <svg class="size-3 transition-transform duration-(--motion-quick)" :class="open && 'rotate-90'" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m6.5 4 4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <RouterLink
        :to="to"
        class="focus-ring flex h-full min-w-0 flex-1 items-center gap-2 rounded-key text-body text-text"
        :aria-current="selected ? 'page' : undefined"
      >
        <slot name="label" />
      </RouterLink>
    </div>
    <Transition name="disclosure" @leave="(_element, done) => done()">
      <div v-if="open">
        <slot />
      </div>
    </Transition>
  </div>
</template>
