<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import PaneHeadline from '@/components/ui/PaneHeadline.vue'
import ConnectionAccessLog from '@/features/connection/components/ConnectionAccessLog.vue'
import ConnectionCredentialPanel from '@/features/connection/components/ConnectionCredentialPanel.vue'
import ConnectionKindIcon from '@/features/connection/components/ConnectionKindIcon.vue'
import ConnectionSharingPanel from '@/features/connection/components/ConnectionSharingPanel.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { ADDRESS_TERM, ROOT_PATH_FIELD } from '@/features/connection/lib/connection-fields'
import { CONNECTION_KIND_LABEL } from '@/features/connection/model/connection'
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
  <section class="flex flex-col gap-5" :aria-label="connection.title" data-testid="connection-detail">
    <PaneHeadline :title="connection.title">
      <template #mark>
        <span class="grid size-10 shrink-0 place-items-center rounded-card border border-border bg-surface-raised">
          <ConnectionKindIcon :kind="connection.kind" :size="22" />
        </span>
      </template>
      <p class="mt-1 flex flex-wrap items-center gap-2">
        <span class="text-text-muted" data-testid="connection-detail-kind">{{ CONNECTION_KIND_LABEL[connection.kind] }}</span>
        <span class="anchor-chip px-1.5 py-px text-caption" data-testid="connection-label-value">{{ connection.label }}</span>
        <span>is the short name sessions use.</span>
      </p>
      <template #actions>
        <AppButton variant="ghost" data-testid="edit-connection" @click="emit('edit')">Edit</AppButton>
        <AppButton variant="danger-quiet" data-testid="delete-connection" @click="emit('delete')">Delete</AppButton>
      </template>
    </PaneHeadline>

    <PaneBlock class="has-[dl:empty]:hidden">
      <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 px-4 py-3.5 text-small">
        <template v-if="connection.baseUrl">
          <dt class="text-text-subtle">{{ ADDRESS_TERM[connection.kind] }}</dt>
          <dd class="truncate font-mono text-text">{{ connection.baseUrl }}</dd>
        </template>
        <template v-if="connection.rootPath && ROOT_PATH_FIELD[connection.kind]">
          <dt class="text-text-subtle">{{ ROOT_PATH_FIELD[connection.kind]?.title }}</dt>
          <dd class="truncate font-mono text-text" data-testid="connection-root-path-value">{{ connection.rootPath }}</dd>
        </template>
        <template v-if="connection.proxyUrl">
          <dt class="text-text-subtle">Proxy</dt>
          <dd class="truncate font-mono text-text" data-testid="connection-proxy-url">{{ connection.proxyUrl }}</dd>
        </template>
        <template v-if="connection.acceptSelfSigned">
          <dt class="text-text-subtle">Certificate</dt>
          <dd class="text-text" data-testid="connection-self-signed">Self-signed accepted</dd>
        </template>
        <template v-if="connection.kubeContext">
          <dt class="text-text-subtle">Context</dt>
          <dd class="font-mono text-text">{{ connection.kubeContext }}</dd>
        </template>
      </dl>
    </PaneBlock>

    <div class="grid grid-cols-2 items-start gap-4 @max-[940px]:grid-cols-1">
      <PaneBlock title="Credential">
        <div class="p-4">
          <ConnectionCredentialPanel ref="credentialPanel" :connection="connection" />
        </div>
      </PaneBlock>

      <PaneBlock title="Shared with">
        <template #header>
          <AppButton size="sm" :disabled="!detail" data-testid="edit-companies" @click="emit('editCompanies')">Edit companies</AppButton>
        </template>
        <div class="p-4">
          <ConnectionSharingPanel :detail="detail" />
        </div>
      </PaneBlock>
    </div>

    <PaneBlock>
      <button
        type="button"
        class="focus-ring flex min-h-12 w-full cursor-pointer items-center gap-2 px-3 text-body font-semibold text-text -outline-offset-2 hover:bg-surface-raised"
        :aria-expanded="logShown"
        data-testid="access-log-toggle"
        @click="toggleLog"
      >
        <svg viewBox="0 0 16 16" class="size-3.5 text-text-subtle transition-transform" :class="logShown && 'rotate-90'" fill="none" aria-hidden="true">
          <path d="m6.5 4 4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        Access log
      </button>
      <div v-if="logOpened" v-show="logShown" class="border-t border-border px-4 py-2">
        <ConnectionAccessLog ref="accessLog" :connection-id="connection.id" />
      </div>
    </PaneBlock>
  </section>
</template>
