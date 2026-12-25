<script setup lang="ts">
import ConnectionFact from '@/features/connection/components/ConnectionFact.vue'
import ConnectionKindIcon from '@/features/connection/components/ConnectionKindIcon.vue'
import type { ConnectionNeed } from '@/features/connection/lib/connection-needs'
import type { ConnectionKind } from '@/features/connection/model/connection'

withDefaults(defineProps<{ kind: ConnectionKind; title: string; text: string; needs?: readonly ConnectionNeed[] }>(), { needs: () => [] })
</script>

<template>
  <div class="flex max-w-[640px] flex-col items-start px-12 pb-12 pt-10 @max-[820px]:px-5">
    <span class="mb-4 grid size-13 place-items-center rounded-card border border-border bg-surface-raised">
      <ConnectionKindIcon :kind="kind" :size="28" decorative />
    </span>
    <h2 class="text-heading font-medium text-text">{{ title }}</h2>
    <p class="mt-1.5 max-w-[62ch] text-body leading-relaxed text-text-muted">{{ text }}</p>
    <dl v-if="needs.length" class="mt-5 w-full border-t border-border" data-testid="connection-needs">
      <ConnectionFact v-for="need in needs" :key="need.term" :term="need.term" :mono="need.mono">{{ need.value }}</ConnectionFact>
    </dl>
    <div v-if="$slots.default" class="mt-5 flex flex-wrap items-center gap-3"><slot /></div>
  </div>
</template>
