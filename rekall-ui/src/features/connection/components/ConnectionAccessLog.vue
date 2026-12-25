<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ConnectionStateGlyph from '@/features/connection/components/ConnectionStateGlyph.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { relativeTime } from '@/common/format/relative-time'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import type { ConnectionId } from '@/model/branded'

/** Every request a terminal made for this connection's credential, newest first. */
const props = defineProps<{ connectionId: ConnectionId }>()

const store = useConnectionsStore()
const { run, isRunning } = useAsyncAction()
const loaded = ref(false)

async function load(): Promise<void> {
  loaded.value = false
  await run(() => store.loadAccess(props.connectionId))
  loaded.value = true
}

onMounted(load)
watch(() => props.connectionId, load)

defineExpose({ reload: load })
</script>

<template>
  <div data-testid="access-log">
    <p v-if="loaded && !store.accessOf(connectionId).length" class="text-caption text-text-subtle">
      No terminal has asked for this credential yet.
    </p>
    <ol v-else>
      <li
        v-for="access in store.accessOf(connectionId)"
        :key="access.id"
        class="flex min-h-8.5 flex-wrap items-center gap-x-2.5 text-small text-text-muted"
        :title="`Terminal ${access.terminalId.slice(0, 8)}`"
        data-testid="access-row"
      >
        <ConnectionStateGlyph :state="access.granted ? 'stored' : 'failed'" :class="access.granted ? 'text-text-subtle' : 'text-danger'" />
        <span class="w-20 shrink-0" :class="!access.granted && 'text-danger'">{{ access.granted ? 'Handed out' : 'Refused' }}</span>
        <span class="min-w-0 flex-1 truncate" :class="access.taskCode && 'font-mono text-caption text-anchor'">{{
          access.taskCode ? `task:${access.taskCode}` : 'a project terminal'
        }}</span>
        <span class="shrink-0 text-text-subtle">{{ relativeTime(access.accessedAt) }}</span>
        <span v-if="access.reason" class="basis-full pb-1.5 pl-6 text-caption text-danger">{{ access.reason }}</span>
      </li>
    </ol>
    <AppButton
      v-if="store.hasMoreAccess(connectionId)"
      size="sm"
      variant="ghost"
      class="mt-2"
      :loading="isRunning"
      @click="run(() => store.loadMoreAccess(connectionId))"
    >
      Older requests
    </AppButton>
  </div>
</template>
