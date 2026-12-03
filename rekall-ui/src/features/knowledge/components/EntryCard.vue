<script setup lang="ts">
import { ref, watchPostEffect } from 'vue'
import EntryAddress from '@/features/knowledge/components/EntryAddress.vue'
import EntryEditKey from '@/features/knowledge/components/EntryEditKey.vue'
import EntryOpenKey from '@/features/knowledge/components/EntryOpenKey.vue'
import TaskCodeChip from '@/features/knowledge/components/TaskCodeChip.vue'
import type { Entry } from '@/features/knowledge/model/entry'

/** One entry in the margin of its page. The marked one is the one a search led to, and is brought into view. */
const props = defineProps<{ entry: Entry; marked: boolean }>()

const emit = defineEmits<{ edit: [] }>()

const card = ref<HTMLLIElement | null>(null)

watchPostEffect(() => {
  if (props.marked) card.value?.scrollIntoView?.({ block: 'nearest' })
})
</script>

<template>
  <li
    ref="card"
    class="group grid gap-1.5 border-t border-border px-1.5 py-2.5 transition-colors duration-(--motion-quick) first:border-t-0 @[560px]:grid-cols-[240px_minmax(0,1fr)] @[560px]:gap-x-4"
    :class="marked && 'bg-accent-soft'"
    :aria-current="marked || undefined"
    :data-testid="`entry-card-${entry.id}`"
  >
    <div class="flex items-center gap-2 @[560px]:col-start-1 @[560px]:row-start-1">
      <span class="min-w-0 flex-1 text-body font-medium text-text">{{ entry.name }}</span>
      <span v-if="entry.environment" class="shrink-0 rounded-key border border-border-strong px-1.5 py-0.5 text-micro leading-none text-text-muted">{{ entry.environment }}</span>
    </div>
    <div class="flex items-start gap-1.5 @[560px]:col-start-2 @[560px]:row-start-1">
      <EntryAddress :address="entry.address" class="flex-1 pt-1" />
      <EntryOpenKey :entry="entry" />
    </div>
    <p v-if="entry.note" class="text-small text-text-muted @[560px]:col-start-1 @[560px]:row-start-2">{{ entry.note }}</p>
    <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-text-subtle @[560px]:col-start-2 @[560px]:row-start-2">
      <span v-if="entry.connectionLabel">via {{ entry.connectionLabel }}</span>
      <TaskCodeChip v-if="entry.sourceTaskCode" :code="entry.sourceTaskCode" />
      <span v-else>added by you</span>
      <EntryEditKey
        :name="entry.name"
        class="ml-auto opacity-0 transition-opacity duration-(--motion-quick) focus-visible:opacity-100 group-hover:opacity-100"
        @edit="emit('edit')"
      />
    </div>
  </li>
</template>
