<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ConnectionCredentialField from '@/features/connection/components/ConnectionCredentialField.vue'
import ConnectionFact from '@/features/connection/components/ConnectionFact.vue'
import ConnectionStateGlyph from '@/features/connection/components/ConnectionStateGlyph.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { relativeTime } from '@/common/format/relative-time'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import type { Connection } from '@/features/connection/model/connection'

/** A connection's credential: whether one is stored, adding, replacing or removing it, and asking the server whether it still works. */
const props = defineProps<{ connection: Connection }>()

const store = useConnectionsStore()
const { run, isRunning: checking } = useAsyncAction()
const field = ref<InstanceType<typeof ConnectionCredentialField> | null>(null)

const check = computed(() => store.checkOf(props.connection.id))

async function runCheck(): Promise<void> {
  await run(() => store.check(props.connection.id))
}

defineExpose({ focusPrimary: () => field.value?.focusPrimary() })
</script>

<template>
  <ConnectionCredentialField ref="field" :connection="connection" />
  <ConnectionFact v-if="connection.credentialSetAt" term="Last check">
    <span v-if="check" class="flex flex-wrap items-center gap-x-2.5 gap-y-1" role="status" data-testid="check-result">
      <span class="inline-flex items-center gap-1.5 text-caption font-medium" :class="check.ok ? 'text-safe' : 'text-danger'">
        <ConnectionStateGlyph :state="check.ok ? 'stored' : 'failed'" />
        {{ check.ok ? 'Works' : 'Check failed' }}
      </span>
      <span class="text-text-muted">{{ check.detail }}</span>
      <span class="text-text-subtle">{{ relativeTime(check.checkedAt) }}</span>
    </span>
    <span v-else class="text-text-subtle">Asks the server whether the stored credential still works.</span>
    <template #actions>
      <AppButton size="sm" variant="secondary" :loading="checking" data-testid="check-connection" @click="runCheck">Check</AppButton>
    </template>
  </ConnectionFact>
</template>
