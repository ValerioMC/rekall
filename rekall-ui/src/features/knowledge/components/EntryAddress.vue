<script setup lang="ts">
import { computed } from 'vue'
import { addressSegments } from '@/features/knowledge/lib/entry-address'

const props = defineProps<{ address: string }>()

const segments = computed(() => addressSegments(props.address))
</script>

<template>
  <code class="min-w-0 font-mono text-caption leading-relaxed text-text [overflow-wrap:anywhere]" data-testid="entry-address"
    ><template v-for="(segment, index) in segments" :key="index">{{ segment }}<wbr /></template
  ></code>
</template>
