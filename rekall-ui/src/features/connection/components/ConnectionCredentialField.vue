<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ConnectionCredentialState from '@/features/connection/components/ConnectionCredentialState.vue'
import ConnectionFact from '@/features/connection/components/ConnectionFact.vue'
import ConnectionStoredCredential from '@/features/connection/components/ConnectionStoredCredential.vue'
import ConnectionCredentialInput from '@/features/connection/components/ConnectionCredentialInput.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { CREDENTIAL_TERM } from '@/features/connection/lib/connection-fields'
import { credentialNoun, emptyDraft, isComplete } from '@/features/connection/lib/credential-draft'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import type { Connection, CredentialDraft } from '@/features/connection/model/connection'

const props = defineProps<{ connection: Connection }>()

const store = useConnectionsStore()
const { run, isRunning } = useAsyncAction()
const row = ref<InstanceType<typeof ConnectionFact> | null>(null)
const editing = ref(false)
const draft = ref<CredentialDraft>(emptyDraft(props.connection.kind))

const noun = computed(() => credentialNoun(props.connection.kind))

function start(): void {
  draft.value = emptyDraft(props.connection.kind)
  editing.value = true
}

/** The typed credential is dropped whatever the answer, so it never outlives its one request. */
function stop(): void {
  draft.value = emptyDraft(props.connection.kind)
  editing.value = false
}

async function save(): Promise<void> {
  if (!isComplete(draft.value)) return
  const sending = draft.value
  draft.value = emptyDraft(props.connection.kind)
  const saved = await run(
    () => store.setCredential(props.connection.id, sending),
    `Stored the ${noun.value} of ${props.connection.title}`
  )
  if (saved) stop()
}

async function clear(): Promise<void> {
  await run(
    () => store.clearCredential(props.connection.id),
    `Removed the ${noun.value} of ${props.connection.title}`
  )
}

function focusPrimary(): void {
  const root: HTMLElement | undefined = row.value?.$el
  root?.querySelector<HTMLElement>('[data-testid="replace-credential"]')?.focus()
}

defineExpose({ focusPrimary })
</script>

<template>
  <ConnectionFact ref="row" :term="CREDENTIAL_TERM[connection.kind]" data-testid="credential-field">
    <ConnectionCredentialState
      :credential-set-at="connection.credentialSetAt"
      :noun="noun"
      :quiet="connection.credentialSetAt !== null"
      detailed
      :data-testid="connection.credentialSetAt ? 'credential-set' : 'credential-missing'"
    />
    <span v-if="!connection.credentialSetAt" class="text-small text-text-subtle" data-testid="credential-none-note">
      Sessions cannot reach {{ connection.title }} until one is added.
      <template v-if="connection.kind === 'KUBERNETES'">Its server and context are read from it.</template>
    </span>
    <ConnectionStoredCredential v-else-if="!editing" :connection="connection" />

    <template v-if="!editing" #actions>
      <AppButton size="sm" :variant="connection.credentialSetAt ? 'secondary' : 'primary'" data-testid="replace-credential" @click="start">
        {{ connection.credentialSetAt ? 'Replace' : `Add ${noun}` }}
      </AppButton>
      <AppButton
        v-if="connection.credentialSetAt"
        size="sm"
        variant="danger-quiet"
        :loading="isRunning"
        :aria-label="`Remove the ${noun}`"
        data-testid="clear-credential"
        @click="clear"
      >
        Remove
      </AppButton>
    </template>

    <template v-if="editing" #below>
      <div class="flex max-w-[560px] flex-col gap-2">
        <ConnectionCredentialInput v-model="draft" />
        <div class="flex justify-end gap-2">
          <AppButton size="sm" variant="ghost" @click="stop">Cancel</AppButton>
          <AppButton
            size="sm"
            variant="primary"
            :disabled="!isComplete(draft)"
            :loading="isRunning"
            data-testid="save-credential"
            @click="save"
          >
            Store {{ noun }}
          </AppButton>
        </div>
      </div>
    </template>
  </ConnectionFact>
</template>
