<script setup lang="ts">
import { computed } from 'vue'
import EntryAddress from '@/features/knowledge/components/EntryAddress.vue'
import type { EntryDifference } from '@/features/knowledge/lib/comparison'

/** What restoring a page does to its entries. */
const props = defineProps<{ difference: EntryDifference }>()

const groups = computed(() =>
  [
    { title: 'Restoring brings back these entries:', entries: props.difference.back },
    { title: 'Restoring removes these entries:', entries: props.difference.gone }
  ].filter((group) => group.entries.length > 0)
)
</script>

<template>
  <div class="flex flex-col gap-1.5 text-small text-text-muted" data-testid="restored-entries">
    <p v-for="group in groups" :key="group.title">
      {{ group.title }}
      <span v-for="entry in group.entries" :key="`${entry.name}:${entry.environment}`" class="ml-1">
        <b class="text-text">{{ entry.name }}</b> <EntryAddress :address="entry.address" />
      </span>
    </p>
    <p v-if="!groups.length">Its Where to find it entries stay as they are.</p>
  </div>
</template>
