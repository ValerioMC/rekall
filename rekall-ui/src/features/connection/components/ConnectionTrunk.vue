<script setup lang="ts">
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import ConnectionCredentialState from '@/features/connection/components/ConnectionCredentialState.vue'
import ProjectConnectionRow from '@/features/connection/components/ProjectConnectionRow.vue'
import { TARGET_WORDS } from '@/features/connection/lib/connection-fields'
import { credentialNoun } from '@/features/connection/lib/credential-draft'
import type { ConnectionTrunk } from '@/features/connection/lib/connection-trunks'
import type { ProjectConnection, ProjectConnectionInput } from '@/features/connection/model/connection'

/**
 * One connection and the bindings this project hangs off it. The credential's state is read-only
 * here; the link goes to the connection in the Connections screen, where it is changed.
 */
defineProps<{ trunk: ConnectionTrunk; returnTo: string; checkFailed: boolean }>()

const emit = defineEmits<{
  addTarget: []
  save: [binding: ProjectConnection, input: ProjectConnectionInput]
  unbind: [binding: ProjectConnection]
  importIssues: [binding: ProjectConnection]
  fillProject: [binding: ProjectConnection]
}>()
</script>

<template>
  <section :aria-label="trunk.title" :data-testid="`trunk-${trunk.connectionId}`">
    <header class="mb-1 flex min-h-12 flex-wrap items-center gap-x-3.5 gap-y-0.5 border-b border-border pb-1.5 pl-2 pt-2">
      <h3 class="text-title font-semibold text-text">{{ trunk.title }}</h3>
      <span class="min-w-0 truncate font-mono text-caption text-text-subtle">{{ trunk.endpoint }}</span>
      <ConnectionCredentialState
        :credential-set-at="trunk.credentialSetAt"
        :noun="credentialNoun(trunk.kind)"
        :check-failed="checkFailed"
        :quiet="trunk.credentialSetAt !== null"
        :data-testid="trunk.credentialSetAt ? 'project-connection-stored' : 'project-connection-missing'"
      />
      <span class="ml-auto flex items-center gap-3.5">
        <RouterLink
          :to="{ name: 'connections', params: { id: trunk.connectionId }, query: { returnTo } }"
          class="focus-ring rounded-key text-caption text-text-muted underline-offset-[3px] hover:text-text hover:underline"
          :aria-label="`Open ${trunk.title} in Connections`"
          data-testid="open-in-connections"
          >Open in Connections</RouterLink
        >
        <AppButton size="sm" variant="secondary" :title="`Use ${trunk.title} once more`" data-testid="add-target" @click="emit('addTarget')"
          >+ {{ TARGET_WORDS[trunk.kind].add }}</AppButton
        >
      </span>
    </header>
    <ul>
      <li v-for="binding in trunk.bindings" :key="binding.id">
        <ProjectConnectionRow
          :binding="binding"
          :root-path="trunk.rootPath"
          @save="emit('save', binding, $event)"
          @unbind="emit('unbind', binding)"
          @import-issues="emit('importIssues', binding)"
          @fill-project="emit('fillProject', binding)"
        />
      </li>
    </ul>
  </section>
</template>
