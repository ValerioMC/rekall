<script setup lang="ts">
import { computed } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useExternalLink } from '@/composables/useExternalLink'
import { isWebAddress } from '@/features/knowledge/lib/entry-address'
import type { Entry } from '@/features/knowledge/model/entry'

/** What an entry's address is for: a web address opens in the browser, a command or a path is copied. */
const props = defineProps<{ entry: Entry }>()

const { follow } = useExternalLink()
const { run } = useAsyncAction()
const opens = computed(() => isWebAddress(props.entry.address))

async function copy(): Promise<void> {
  await run(async () => navigator.clipboard.writeText(props.entry.address), `Copied ${props.entry.address}`)
}
</script>

<template>
  <a
    v-if="opens"
    :href="entry.address"
    target="_blank"
    rel="noopener noreferrer"
    class="key-slate focus-ring grid size-7 shrink-0 place-items-center rounded-control"
    :aria-label="`Open ${entry.name}`"
    title="Open in the browser"
    data-testid="entry-open"
    @click="follow($event, entry.address)"
  >
    <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M9 3h4v4M13 3 7.5 8.5M11.5 9.5V13h-9V4h3.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </a>
  <button
    v-else
    type="button"
    class="key-slate focus-ring grid size-7 shrink-0 cursor-pointer place-items-center rounded-control"
    :aria-label="`Copy ${entry.name}`"
    title="Copy"
    data-testid="entry-copy"
    @click="copy"
  >
    <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6 6h7.5v7.5H6ZM10 6V2.5H2.5V10H6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </button>
</template>
