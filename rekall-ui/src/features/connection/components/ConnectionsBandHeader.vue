<script setup lang="ts">
import ConnectionKindIcon from '@/features/connection/components/ConnectionKindIcon.vue'
import { plural } from '@/features/connection/lib/connection-impact'
import type { ConnectionBand } from '@/features/connection/lib/connection-bands'
import { CONNECTION_KIND_LABEL } from '@/features/connection/model/connection'

/** A kind's band header over its connections: fold toggle, the kind's logo, its count and what in it waits on a person. */
defineProps<{ band: ConnectionBand; open: boolean }>()

defineEmits<{ toggle: [] }>()
</script>

<template>
  <div
    role="row"
    class="flex min-h-9 items-center bg-surface-raised px-3 py-1.5 transition-[border-color] duration-(--motion-quick)"
    :class="open ? 'border-b border-border' : 'border-b border-transparent'"
    data-testid="connection-band-header"
    :data-kind="band.kind"
  >
    <div role="rowheader" class="flex min-w-0 flex-1 items-center gap-2">
      <button
        type="button"
        class="focus-ring flex min-w-0 items-center gap-2 rounded-key py-0.5 pr-1 text-left transition-colors duration-(--motion-quick) hover:bg-surface-hover"
        :aria-expanded="open"
        :aria-label="`${open ? 'Collapse' : 'Expand'} ${CONNECTION_KIND_LABEL[band.kind]}`"
        data-testid="connection-band-toggle"
        @click="$emit('toggle')"
      >
        <svg
          class="size-3 shrink-0 text-text-subtle transition-transform duration-(--motion-quick)"
          :class="open && 'rotate-90'"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path d="m6.5 4 4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <ConnectionKindIcon :kind="band.kind" :size="18" />
        <span class="truncate text-body font-semibold text-text">{{ CONNECTION_KIND_LABEL[band.kind] }}</span>
      </button>

      <span class="shrink-0 text-caption tabular-nums text-text-subtle" data-testid="connection-band-count">
        {{ plural(band.connections.length, 'connection') }}
      </span>

      <span class="ml-auto flex min-w-0 shrink-0 items-center gap-3 text-caption text-text-muted">
        <span v-if="band.checkFailed" class="inline-flex items-center gap-1.5" data-testid="connection-band-failed">
          <span class="size-1.5 shrink-0 rounded-full bg-danger" aria-hidden="true" />
          {{ band.checkFailed }} check failed
        </span>
        <span v-if="band.missingCredential" class="inline-flex items-center gap-1.5" data-testid="connection-band-missing">
          <span class="size-1.5 shrink-0 rounded-full bg-warn" aria-hidden="true" />
          {{ band.missingCredential }} without credential
        </span>
        <span v-if="band.unshared" class="inline-flex items-center gap-1.5" data-testid="connection-band-unshared">
          <span class="size-1.5 shrink-0 rounded-full bg-warn" aria-hidden="true" />
          {{ band.unshared }} not shared
        </span>
      </span>
    </div>
  </div>
</template>
