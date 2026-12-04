<script setup lang="ts">
import NavPageIcon from '@/components/console/NavPageIcon.vue'
import type { NavAlertTone, NavIcon } from '@/model/nav-tab'

/** A menu alert: a count that needs the reader, in the amber of "act" or the danger tone, read out in words. */
withDefaults(defineProps<{ count: number; label: string; tone?: NavAlertTone; icon?: NavIcon }>(), { tone: 'danger', icon: undefined })
</script>

<template>
  <span
    class="inline-flex h-4 min-w-4 items-center justify-center gap-0.5 rounded-key px-1 text-micro font-semibold leading-none tabular-nums"
    :class="tone === 'danger' ? 'bg-danger text-canvas' : 'bg-accent text-accent-ink'"
    :aria-label="label"
    :title="label"
    data-testid="nav-alert-count"
  >
    <NavPageIcon v-if="icon" :icon="icon" class="size-3!" />
    {{ count > 99 ? '99+' : count }}
  </span>
</template>
