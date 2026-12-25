<script setup lang="ts">
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import ConnectionCredentialState from '@/features/connection/components/ConnectionCredentialState.vue'
import { scopeOf } from '@/features/connection/lib/connection-scope'
import { credentialNoun } from '@/features/connection/lib/credential-draft'
import type { Connection } from '@/features/connection/model/connection'

/** One connection a project could bind: what decides the choice (its title, what it covers, whether it has a credential) and a way to use it. */
defineProps<{ connection: Connection; returnTo: string }>()
const emit = defineEmits<{ use: [] }>()
</script>

<template>
  <div class="flex min-h-11 flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-border py-1 pl-2" data-testid="connection-option">
    <span class="min-w-0 truncate text-body font-medium text-text">{{ connection.title }}</span>
    <span class="min-w-0 truncate font-mono text-caption text-text-subtle" data-testid="connection-option-scope">{{
      scopeOf(connection)
    }}</span>
    <ConnectionCredentialState :credential-set-at="connection.credentialSetAt" :noun="credentialNoun(connection.kind)" quiet />
    <RouterLink
      v-if="!connection.credentialSetAt"
      :to="{ name: 'connections', params: { id: connection.id }, query: { returnTo } }"
      class="focus-ring rounded-key text-caption text-text-muted underline-offset-[3px] hover:text-text hover:underline"
      data-testid="add-credential-link"
      >Add one first</RouterLink
    >
    <AppButton class="ml-auto" size="sm" variant="secondary" :aria-label="`Bind ${connection.title}`" :data-testid="`use-connection-${connection.id}`" @click="emit('use')"
      >Bind</AppButton
    >
  </div>
</template>
