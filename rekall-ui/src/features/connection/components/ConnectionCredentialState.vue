<script setup lang="ts">
import { computed } from 'vue'
import ConnectionStateGlyph from '@/features/connection/components/ConnectionStateGlyph.vue'
import { relativeTime } from '@/common/format/relative-time'

/**
 * A credential's state as a shape and a word, never colour alone: a filled tick when stored, a
 * warning triangle when a check failed, an empty ring when there is none. `quiet` keeps the
 * stored case, and a missing credential nothing is waiting on, at the Subtle tone so a list shows only what waits on a person in a state colour.
 */
const props = withDefaults(defineProps<{ credentialSetAt: string | null; noun?: string; checkFailed?: boolean; detailed?: boolean; quiet?: boolean }>(), {
  noun: 'credential',
  checkFailed: false,
  detailed: false,
  quiet: false
})

type State = 'failed' | 'stored' | 'missing'

const state = computed<State>(() => {
  if (!props.credentialSetAt) return 'missing'
  return props.checkFailed ? 'failed' : 'stored'
})

const text = computed(() => {
  if (state.value === 'missing') return `No ${props.noun}`
  if (state.value === 'failed') return 'Check failed'
  return props.detailed && props.credentialSetAt ? `Stored ${relativeTime(props.credentialSetAt)}` : 'Stored'
})

const tone = computed(() => ({ failed: 'text-danger', stored: props.quiet ? 'text-text-subtle' : 'text-safe', missing: props.quiet ? 'text-text-subtle' : 'text-warn' })[state.value])
</script>

<template>
  <span class="inline-flex items-center gap-1.5 whitespace-nowrap text-caption font-medium" :class="tone" :data-state="state">
    <ConnectionStateGlyph :state="state" />
    {{ text }}
  </span>
</template>
