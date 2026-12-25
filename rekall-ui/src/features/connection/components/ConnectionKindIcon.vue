<script setup lang="ts">
import { computed } from 'vue'
import { CONNECTION_KIND_PATH } from '@/features/connection/lib/connection-kind-glyph'
import { CONNECTION_KIND_LABEL, type ConnectionKind } from '@/features/connection/model/connection'

/** A connection kind as its system's logo, in the brand colour or, muted, in the colour of the text beside it. */
const props = withDefaults(defineProps<{ kind: ConnectionKind; size?: number; muted?: boolean; decorative?: boolean }>(), {
  size: 16,
  muted: false,
  decorative: false
})

const BRAND: Readonly<Record<ConnectionKind, string>> = {
  GITLAB: 'text-brand-gitlab',
  GITHUB: 'text-text',
  KUBERNETES: 'text-brand-kubernetes',
  JIRA: 'text-brand-jira',
  CONFLUENCE: 'text-brand-confluence',
  GRAFANA: 'text-brand-grafana'
}

const path = computed(() => CONNECTION_KIND_PATH[props.kind])
</script>

<template>
  <svg
    class="shrink-0"
    :class="muted ? 'text-text-subtle' : BRAND[kind]"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="currentColor"
    :role="decorative ? undefined : 'img'"
    :aria-hidden="decorative || undefined"
    :data-kind="kind"
  >
    <title v-if="!decorative">{{ CONNECTION_KIND_LABEL[kind] }}</title>
    <path :d="path" />
  </svg>
</template>
