<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ConnectionAccessLog from '@/features/connection/components/ConnectionAccessLog.vue'
import ConnectionCredentialPanel from '@/features/connection/components/ConnectionCredentialPanel.vue'
import ConnectionFact from '@/features/connection/components/ConnectionFact.vue'
import ConnectionSharingPanel from '@/features/connection/components/ConnectionSharingPanel.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { ADDRESS_TERM, ROOT_PATH_FIELD } from '@/features/connection/lib/connection-fields'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import type { Connection } from '@/features/connection/model/connection'

/** One connection in full: where it points, its credential, who it is shared with and who has asked for the credential. */
const props = defineProps<{ connection: Connection }>()
const emit = defineEmits<{ edit: []; delete: []; editCompanies: [] }>()

const store = useConnectionsStore()
const { run } = useAsyncAction()
const credentialPanel = ref<InstanceType<typeof ConnectionCredentialPanel> | null>(null)
const accessLog = ref<InstanceType<typeof ConnectionAccessLog> | null>(null)
const logOpened = ref(false)
const logShown = ref(false)

const detail = computed(() => store.detailOf(props.connection.id))
const rootPathField = computed(() => ROOT_PATH_FIELD[props.connection.kind])

async function loadDetail(): Promise<void> {
  await run(() => store.loadDetail(props.connection.id))
}

function toggleLog(): void {
  logShown.value = !logShown.value
  logOpened.value = true
}

onMounted(loadDetail)
watch(() => props.connection.id, loadDetail)
watch(() => props.connection.updatedAt, loadDetail)

defineExpose({
  refresh: async () => {
    await loadDetail()
    await accessLog.value?.reload()
  },
  focusCredential: () => credentialPanel.value?.focusPrimary()
})
</script>

<template>
  <article class="min-w-0 px-5 pb-3 pt-4" :aria-label="connection.title" data-testid="connection-detail">
    <header class="-mr-2.5 flex items-start gap-1">
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-heading font-medium text-text" :title="connection.title" data-testid="connection-detail-title">
          {{ connection.title }}
        </h2>
        <p class="mt-1 text-small text-text-subtle">
          Sessions call it
          <span class="anchor-chip px-1.5 py-px text-caption" data-testid="connection-label-value">{{ connection.label }}</span>
        </p>
      </div>
      <AppButton variant="ghost" data-testid="edit-connection" @click="emit('edit')">Edit</AppButton>
      <AppButton variant="danger-quiet" data-testid="delete-connection" @click="emit('delete')">Delete</AppButton>
    </header>

    <dl class="mt-3.5 border-t border-border">
      <ConnectionFact v-if="connection.baseUrl" :term="ADDRESS_TERM[connection.kind]" mono>{{ connection.baseUrl }}</ConnectionFact>
      <ConnectionFact v-if="connection.rootPath && rootPathField" :term="rootPathField.title" mono>
        <span data-testid="connection-root-path-value">{{ connection.rootPath }}</span>
      </ConnectionFact>
      <ConnectionFact v-if="connection.kubeContext" term="Context" mono>{{ connection.kubeContext }}</ConnectionFact>
      <ConnectionFact v-if="connection.proxyUrl" term="Proxy" mono>
        <span data-testid="connection-proxy-url">{{ connection.proxyUrl }}</span>
      </ConnectionFact>
      <ConnectionFact v-if="connection.acceptSelfSigned" term="Certificate">
        <span data-testid="connection-self-signed">Self-signed accepted</span>
      </ConnectionFact>
      <ConnectionCredentialPanel ref="credentialPanel" :connection="connection" />
    </dl>

    <ConnectionSharingPanel class="mt-6" :detail="detail" @edit-companies="emit('editCompanies')" />

    <section class="mt-5 border-t border-border">
      <button
        type="button"
        class="focus-ring flex h-11 w-full cursor-pointer items-center gap-2 rounded-key text-body font-semibold text-text"
        :aria-expanded="logShown"
        data-testid="access-log-toggle"
        @click="toggleLog"
      >
        <svg viewBox="0 0 16 16" class="size-3 text-text-subtle transition-transform duration-(--motion-quick)" :class="logShown && 'rotate-90'" fill="none" aria-hidden="true">
          <path d="m6.5 4 4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        Access log
      </button>
      <div v-if="logOpened" v-show="logShown" class="pb-3 pl-5">
        <ConnectionAccessLog ref="accessLog" :connection-id="connection.id" />
      </div>
    </section>
  </article>
</template>
