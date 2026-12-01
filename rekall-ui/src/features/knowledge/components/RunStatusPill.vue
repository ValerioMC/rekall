<script setup lang="ts">
import { computed } from 'vue'
import StatusPill, { type StatusPillTone } from '@/components/ui/StatusPill.vue'
import type { RunStatus } from '@/features/knowledge/lib/restructure-runs'
import type { ChangeStatus } from '@/features/knowledge/model/change'

/** A change or a restructure as one word: on trial is the session's colour, kept is done, the rest quiet. */
const props = defineProps<{ status: ChangeStatus | RunStatus }>()

const WORDS: Readonly<Record<ChangeStatus | RunStatus, readonly [string, StatusPillTone]>> = {
  WAITING: ['Waiting', 'progress'],
  ON_TRIAL: ['On trial', 'running'],
  KEPT: ['Kept', 'done'],
  PARTLY_KEPT: ['Partly kept', 'done'],
  REVERTED: ['Reverted', 'neutral'],
  REJECTED: ['Rejected', 'neutral'],
  ACCEPTED: ['Accepted', 'done']
}

const word = computed(() => WORDS[props.status])
</script>

<template>
  <StatusPill :tone="word[1]" :data-status="status">{{ word[0] }}</StatusPill>
</template>
