<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import ConnectionEmptyState from '@/features/connection/components/ConnectionEmptyState.vue'
import ConnectionOption from '@/features/connection/components/ConnectionOption.vue'
import ConnectionProjectBinder from '@/features/connection/components/ConnectionProjectBinder.vue'
import ConnectionSheet from '@/features/connection/components/ConnectionSheet.vue'
import ConnectionSystemBar from '@/features/connection/components/ConnectionSystemBar.vue'
import ConnectionTrunk from '@/features/connection/components/ConnectionTrunk.vue'
import ConfluenceImportDialog from '@/features/connection/components/ConfluenceImportDialog.vue'
import JiraImportDialog from '@/features/connection/components/JiraImportDialog.vue'
import RepositoryDiscoveryResult from '@/features/connection/components/RepositoryDiscoveryResult.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { BINDING_COLUMNS, TARGET_WORDS } from '@/features/connection/lib/connection-fields'
import { firstKindOf } from '@/features/connection/lib/connection-order'
import { projectSystems } from '@/features/connection/lib/connection-systems'
import { connectionTrunks, trunkMatching, unusedConnections } from '@/features/connection/lib/connection-trunks'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import type { Project } from '@/features/catalog/model/catalog'
import { CONNECTION_KIND_LABEL, CONNECTION_KIND_NOUN } from '@/features/connection/model/connection'
import type {
  Connection,
  ConnectionKind,
  ProjectConnection,
  ProjectConnectionInput,
  RepositoryDiscovery
} from '@/features/connection/model/connection'
import type { ConnectionId } from '@/model/branded'

/**
 * The systems this project's sessions reach, as the connections shared with its company and the
 * bindings the project hangs off each: a label a session names it by and the GitLab project path,
 * GitHub repository, namespace or Jira project key it is narrowed to. This screen only binds: a
 * credential, a check and the companies a connection is shared with are changed in the
 * Connections screen, one link away. A connection can be created here, shared with the project's
 * company and bound in one go. A GitLab one is bound through the path field, which checks the path
 * against the instance; the others bind the whole connection and are narrowed in their row.
 */
const props = defineProps<{ project: Project }>()

const FILTER_FROM = 7
const PANEL_ID = 'project-connections-system'

const store = useConnectionsStore()
const consoleStore = useConsoleStore()
const toast = useToastStore()
const components = useProjectComponentsStore()
const { run } = useAsyncAction()
const { run: runDiscovery, isRunning: isDiscovering } = useAsyncAction()
const discovery = ref<RepositoryDiscovery | null>(null)
const query = ref('')
const creating = ref(false)
const gitlabBinder = ref<Connection | null>(null)
const importing = ref<ProjectConnection | null>(null)
const filling = ref<ProjectConnection | null>(null)
const returnTo = computed(() => `/projects/${props.project.id}`)
const companies = computed(() =>
  consoleStore.companies.map((company) => ({ id: company.id, name: company.name, logoImageVersion: company.logoImageVersion ?? null }))
)
const hubQuery = computed(() => ({ company: props.project.companyId, returnTo: returnTo.value }))

const bindings = computed(() => store.projectConnectionsOf(props.project.id))
const companyConnections = computed(() => store.connectionsOf(props.project.companyId))
const trunks = computed(() => connectionTrunks(bindings.value, companyConnections.value))
const failed = computed<ReadonlySet<ConnectionId>>(
  () => new Set(trunks.value.map((trunk) => trunk.connectionId).filter((id) => store.checkOf(id)?.ok === false))
)
const systems = computed(() => projectSystems(trunks.value, companyConnections.value, failed.value))

const openKind = ref<ConnectionKind>('KUBERNETES')
const openTrunks = computed(() => trunks.value.filter((trunk) => trunk.kind === openKind.value))
const openBindingCount = computed(() => openTrunks.value.reduce((count, trunk) => count + trunk.bindings.length, 0))
const shownTrunks = computed(() => openTrunks.value.map((trunk) => trunkMatching(trunk, query.value)).filter((trunk) => trunk !== null))
const unused = computed(() =>
  unusedConnections(bindings.value, companyConnections.value).filter((connection) => connection.kind === openKind.value)
)
const existsElsewhere = computed(() => store.connections.some((connection) => connection.kind === openKind.value))
const holdsRepositories = computed(() => openKind.value === 'GITLAB' || openKind.value === 'GITHUB')

async function bind(connectionId: ConnectionId): Promise<void> {
  const connection = companyConnections.value.find((known) => known.id === connectionId)
  if (connection?.kind === 'GITLAB') {
    gitlabBinder.value = connection
    return
  }
  await run(
    () => store.bind(props.project.id, connectionId, { target: null }),
    connection ? `${props.project.title} now uses ${connection.title}` : undefined
  )
}

async function save(binding: ProjectConnection, input: ProjectConnectionInput): Promise<void> {
  await run(() => store.updateBinding(props.project.id, binding.id, input), `Saved ${input.label ?? binding.label}`)
}

async function unbind(binding: ProjectConnection): Promise<void> {
  await run(
    () => store.unbind(props.project.id, binding.id),
    `${props.project.title} no longer uses ${binding.label}`
  )
}

/** The components list is read again too, since discovery adds a component per repository. */
async function discover(): Promise<void> {
  const found = await runDiscovery(async () => {
    const result = await store.discover(props.project.id)
    await components.load(props.project.id)
    return result
  })
  if (found) discovery.value = found
}

async function bindCreated(connection: Connection): Promise<void> {
  openKind.value = connection.kind
  try {
    await store.bind(props.project.id, connection.id, { target: null })
    toast.notify(`${props.project.title} now uses ${connection.title}`)
  } catch (failure) {
    const reason = failure instanceof Error ? failure.message : 'the server refused it'
    toast.notifyError(new Error(`${connection.title} was created but not bound to ${props.project.title}: ${reason}`))
  }
}

watch(
  [() => props.project.id, () => store.loaded && store.isProjectLoaded(props.project.id)],
  ([, ready]) => {
    discovery.value = null
    if (ready) openKind.value = firstKindOf(trunks.value) ?? firstKindOf(companyConnections.value) ?? 'KUBERNETES'
  },
  { immediate: true }
)

watch([() => props.project.id, openKind], () => {
  gitlabBinder.value = null
  query.value = ''
})
</script>

<template>
  <section
    class="flex h-full min-h-0 flex-col overflow-hidden rounded-card border border-border bg-surface shadow-[var(--shadow-raised)]"
    aria-label="Connections"
    data-testid="project-connections"
  >
    <header class="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
      <div class="min-w-[260px] flex-1">
        <h2 class="text-title font-semibold tracking-[-0.01em] text-text">What {{ project.title }}’s sessions can reach</h2>
        <p class="mt-0.5 text-small text-text-subtle">Credentials are kept on the connection and never shown to a session.</p>
      </div>
      <input
        v-if="openBindingCount > FILTER_FROM"
        v-model="query"
        type="search"
        autocomplete="off"
        spellcheck="false"
        :aria-label="`Filter the ${TARGET_WORDS[openKind].units}`"
        :placeholder="`Filter by name or ${TARGET_WORDS[openKind].unit}`"
        class="field text-text h-7 w-[220px] max-w-full rounded-control px-2.5 text-small"
        data-testid="connections-filter"
      />
      <AppButton
        v-if="project.repoFolder && holdsRepositories"
        size="sm"
        variant="secondary"
        :disabled="isDiscovering"
        title="Bind every git repository under the project folder whose origin is on a GitLab or GitHub with a token"
        data-testid="discover-repositories"
        @click="discover"
        >{{ isDiscovering ? 'Finding…' : 'Find repositories' }}</AppButton
      >
      <RouterLink
        :to="{ name: 'connections', query: { ...hubQuery, kind: openKind } }"
        class="focus-ring key-slate inline-flex h-7 items-center rounded-control px-3 text-caption font-medium"
        data-testid="manage-connections-link"
        >Manage connections</RouterLink
      >
      <AppButton size="sm" :variant="gitlabBinder ? 'secondary' : 'primary'" data-testid="new-project-connection" @click="creating = true"
        >+ New {{ CONNECTION_KIND_NOUN[openKind] }}</AppButton
      >
    </header>

    <ConnectionSystemBar v-model="openKind" :systems="systems" :panel-id="PANEL_ID" />

    <div
      :id="PANEL_ID"
      role="tabpanel"
      :aria-label="CONNECTION_KIND_LABEL[openKind]"
      class="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-1"
      :data-testid="`connection-kind-${openKind}`"
    >
      <Transition name="disclosure" @leave="(_element, done) => done()">
        <RepositoryDiscoveryResult v-if="discovery && holdsRepositories" class="mb-4 mt-3" :discovery="discovery" @dismiss="discovery = null" />
      </Transition>
      <ConnectionProjectBinder
        v-if="gitlabBinder"
        :key="gitlabBinder.id"
        class="mb-4 mt-3"
        :connection-id="gitlabBinder.id"
        :connection-title="gitlabBinder.title"
        :kind="gitlabBinder.kind"
        :credential-set="!!gitlabBinder.credentialSetAt"
        :base-url="gitlabBinder.baseUrl"
        :root-path="gitlabBinder.rootPath"
        :locked-project-id="project.id"
        :projects="[project]"
        @close="gitlabBinder = null"
        @bound="gitlabBinder = null"
      />

      <template v-if="shownTrunks.length">
        <div class="grid min-h-8 items-center gap-x-3 border-b border-border text-caption text-text-subtle" :class="BINDING_COLUMNS">
          <span class="pl-2.5">Name in sessions</span>
          <span class="pl-2.5">{{ TARGET_WORDS[openKind].column }}</span>
        </div>
        <div class="flex flex-col gap-4">
          <ConnectionTrunk
            v-for="trunk in shownTrunks"
            :key="trunk.connectionId"
            :trunk="trunk"
            :return-to="returnTo"
            :check-failed="failed.has(trunk.connectionId)"
            @add-target="bind(trunk.connectionId)"
            @save="save"
            @unbind="unbind"
            @import-issues="importing = $event"
            @fill-project="filling = $event"
          />
        </div>
      </template>
      <p v-else-if="openTrunks.length" class="py-6 pl-2 text-small text-text-subtle" data-testid="connections-no-match">
        No binding matches “{{ query.trim() }}”.
      </p>

      <section v-if="unused.length" :class="openTrunks.length ? 'mt-7' : 'mt-4'" data-testid="unused-connections">
        <h3 class="pb-1.5 pl-2 text-small font-semibold text-text-muted">
          {{
            openTrunks.length
              ? `Also shared with ${project.companyName}`
              : `Shared with ${project.companyName}, not used by ${project.title}`
          }}
        </h3>
        <ConnectionOption v-for="connection in unused" :key="connection.id" :connection="connection" :return-to="returnTo" @use="bind(connection.id)" />
      </section>

      <ConnectionEmptyState
        v-if="!openTrunks.length && !unused.length"
        :kind="openKind"
        :title="`No ${CONNECTION_KIND_NOUN[openKind]} is shared with ${project.companyName}`"
        :text="`A session on ${project.title} reaches only the connections its company shares. Create one here and it is shared with ${project.companyName} and bound to ${project.title} in one go.`"
        data-testid="no-shared-connections"
      >
        <RouterLink
          v-if="existsElsewhere"
          :to="{ name: 'connections', query: { kind: openKind, returnTo } }"
          class="focus-ring key-slate inline-flex h-8 items-center rounded-control px-3.5 text-body"
          data-testid="shared-connections-link"
          >Share one that exists</RouterLink
        >
      </ConnectionEmptyState>
    </div>

    <Teleport to="body">
      <Transition name="slide-over">
        <ConnectionSheet
          v-if="creating"
          :connection="null"
          :initial-kind="openKind"
          :initial-company-ids="[project.companyId]"
          :bind-to-project="project.title"
          :companies="companies"
          @close="creating = false"
          @saved="bindCreated"
        />
      </Transition>
      <Transition name="dialog">
        <JiraImportDialog v-if="importing" :binding="importing" @close="importing = null" />
      </Transition>
      <Transition name="dialog">
        <ConfluenceImportDialog v-if="filling" :binding="filling" @close="filling = null" />
      </Transition>
    </Teleport>
  </section>
</template>
