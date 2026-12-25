<script setup lang="ts">
import { computed } from 'vue'
import { wholeScope } from '@/features/connection/lib/connection-fields'
import { splitTarget } from '@/features/connection/lib/target-scope'
import type { ConnectionKind } from '@/features/connection/model/connection'

const props = defineProps<{ kind: ConnectionKind; target: string | null; rootPath: string | null }>()

const parts = computed(() => (props.target ? splitTarget(props.target) : null))
</script>

<template>
  <span v-if="parts" class="flex min-w-0 whitespace-nowrap font-mono text-caption text-text" :title="target ?? undefined">
    <span v-if="parts.parent" class="truncate text-text-subtle">{{ parts.parent }}</span>
    <span class="min-w-0 shrink-0 truncate" :class="parts.parent ? 'max-w-[75%]' : 'max-w-full'">{{ parts.leaf }}</span>
  </span>
  <span v-else class="truncate text-small text-text-subtle">{{ wholeScope(kind, rootPath) }}</span>
</template>
