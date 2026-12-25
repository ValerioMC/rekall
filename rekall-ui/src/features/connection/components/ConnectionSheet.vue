<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppField from '@/components/ui/AppField.vue'
import AppInput from '@/components/ui/AppInput.vue'
import DialogCloseKey from '@/components/ui/DialogCloseKey.vue'
import ConnectionCompanyPicker from '@/features/connection/components/ConnectionCompanyPicker.vue'
import ConnectionCredentialInput from '@/features/connection/components/ConnectionCredentialInput.vue'
import ConnectionProjectPicker from '@/features/connection/components/ConnectionProjectPicker.vue'
import ConnectionKindPicker from '@/features/connection/components/ConnectionKindPicker.vue'
import ConnectionRootPathField from '@/features/connection/components/ConnectionRootPathField.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { slugify } from '@/features/catalog/model/catalog'
import { CREDENTIAL_FIELD, PROXY_HINT, ROOT_PATH_FIELD, TAKES_SELF_SIGNED, TITLE_EXAMPLE, URL_FIELD } from '@/features/connection/lib/connection-fields'
import { emptyDraft, isComplete, isStarted } from '@/features/connection/lib/credential-draft'
import { bindableProjects } from '@/features/connection/lib/connection-impact'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import { CONNECTION_KIND_NOUN } from '@/features/connection/model/connection'
import type { Connection, ConnectionInput, ConnectionKind, CredentialDraft } from '@/features/connection/model/connection'
import type { CompanyId, ProjectId } from '@/model/branded'

/**
 * Creates a connection, with its credential and the companies it is shared with, or edits one's
 * title, address and root path. On an edit the kind is fixed and companies are changed from the
 * connection itself, so the form never offers two ways to do the same thing.
 */
const props = defineProps<{
  connection: Connection | null
  initialKind: ConnectionKind | null
  initialCompanyIds: readonly CompanyId[]
  bindToProject?: string | null
  companies: readonly { readonly id: CompanyId; readonly name: string; readonly logoImageVersion?: string | null }[]
}>()
const emit = defineEmits<{ close: []; saved: [connection: Connection]; editCompanies: [] }>()

const store = useConnectionsStore()
const consoleStore = useConsoleStore()
const toast = useToastStore()
const { run, isRunning } = useAsyncAction()
const isNew = props.connection === null

const GITHUB_ADDRESS = 'https://github.com'

function usualAddress(of: ConnectionKind): string {
  return of === 'GITHUB' ? GITHUB_ADDRESS : ''
}

const kind = ref<ConnectionKind>(props.connection?.kind ?? props.initialKind ?? 'KUBERNETES')
const title = ref(props.connection?.title ?? '')
const label = ref(props.connection?.label ?? '')
const baseUrl = ref(props.connection?.baseUrl ?? usualAddress(kind.value))
const proxyUrl = ref(props.connection?.proxyUrl ?? '')
const acceptSelfSigned = ref(props.connection?.acceptSelfSigned ?? false)
const rootPath = ref(props.connection?.rootPath ?? '')
const companyIds = ref<readonly CompanyId[]>(props.initialCompanyIds)
const projectIds = ref<readonly ProjectId[]>([])
const credential = ref<CredentialDraft>(emptyDraft(kind.value))
const submitted = ref(false)
const summary = ref<HTMLElement | null>(null)
const titleField = ref<HTMLElement | null>(null)

watch(kind, (next, previous) => {
  if (baseUrl.value === usualAddress(previous)) baseUrl.value = usualAddress(next)
  credential.value = emptyDraft(next)
  rootPath.value = ''
})

const sharedCompanyNames = computed(() =>
  props.companies.filter((company) => props.initialCompanyIds.includes(company.id)).map((company) => company.name)
)
const selectableProjects = computed(() => companyIds.value.flatMap((companyId) => bindableProjects(consoleStore.projects, companyId)))
const projectsToBind = computed(() => selectableProjects.value.filter((project) => projectIds.value.includes(project.id)))
const heading = computed(() => (props.connection ? `Edit ${props.connection.title}` : `New ${CONNECTION_KIND_NOUN[kind.value]}`))
const slug = computed(() => slugify(label.value || title.value))
const urlField = computed(() => URL_FIELD[kind.value])
const credentialField = computed(() => CREDENTIAL_FIELD[kind.value])
const proxyHint = computed(() => PROXY_HINT[kind.value])
const takesSelfSigned = computed(() => TAKES_SELF_SIGNED[kind.value])
const takesRootPath = computed(() => ROOT_PATH_FIELD[kind.value] !== null)

const titleError = computed(() => (!title.value.trim() ? 'A title is required.' : null))
const urlError = computed(() =>
  urlField.value && !baseUrl.value.trim() ? `The ${urlField.value.label} is required.` : null
)
const labelClash = computed(
  () => store.connections.find((known) => known.label === slug.value && known.id !== props.connection?.id) ?? null
)
const labelError = computed(() => {
  if (!slug.value) return null
  return labelClash.value ? `The short name ${slug.value} is already used by ${labelClash.value.title}.` : null
})
const credentialError = computed(() =>
  isStarted(credential.value) && !isComplete(credential.value) ? credentialField.value.incomplete : null
)
const errors = computed(() =>
  [titleError.value, urlError.value, labelError.value, credentialError.value].filter((error): error is string => error !== null)
)

function input(): ConnectionInput {
  const typed = { title: title.value.trim(), label: slug.value }
  const withUrl = urlField.value ? { ...typed, baseUrl: baseUrl.value.trim() } : typed
  const withProxy = proxyHint.value ? { ...withUrl, proxyUrl: proxyUrl.value.trim() } : withUrl
  const withTrust = takesSelfSigned.value ? { ...withProxy, acceptSelfSigned: acceptSelfSigned.value } : withProxy
  const withRoot = takesRootPath.value ? { ...withTrust, rootPath: rootPath.value.trim() } : withTrust
  return isNew ? { ...withRoot, kind: kind.value, companyIds: companyIds.value } : withRoot
}

async function save(): Promise<void> {
  if (isRunning.value) return
  submitted.value = true
  if (errors.value.length) {
    await nextTick()
    summary.value?.focus()
    return
  }
  const sending = isStarted(credential.value) ? credential.value : null
  credential.value = emptyDraft(kind.value)
  const saved = await run(
    () => (props.connection ? store.update(props.connection.id, input()) : store.create(input(), sending)),
    `${isNew ? 'Created' : 'Saved'} ${title.value.trim()}`
  )
  if (saved) {
    if (isNew) await bindChosenProjects(saved)
    emit('saved', saved)
    emit('close')
  }
}

async function bindChosenProjects(created: Connection): Promise<void> {
  for (const project of projectsToBind.value) {
    try {
      await store.bind(project.id, created.id, { target: null })
    } catch (failure) {
      const reason = failure instanceof Error ? failure.message : 'the server refused it'
      toast.notifyError(new Error(`${created.title} was created but not bound to ${project.title}: ${reason}`))
    }
  }
}

onMounted(async () => {
  await nextTick()
  titleField.value?.querySelector('input')?.focus()
})
</script>

<template>
  <AppDialog
    :label="heading"
    placement="right"
    panel-class="sm:max-w-[520px]"
    panel-testid="connection-sheet"
    @dismiss="emit('close')"
  >
    <header class="flex items-center gap-3 px-6 pb-3 pt-4">
      <h2 class="min-w-0 flex-1 truncate text-title font-semibold tracking-[-0.01em] text-text" data-testid="sheet-heading">{{ heading }}</h2>
      <DialogCloseKey @click="emit('close')" />
    </header>

    <form class="min-h-0 flex-1 overflow-y-auto px-6 pb-5 pt-1" novalidate @submit.prevent="save">
      <div
        v-if="submitted && errors.length"
        ref="summary"
        tabindex="-1"
        role="alert"
        class="mb-4 rounded-control border border-danger bg-danger-soft px-3 py-2 text-small text-danger"
        data-testid="error-summary"
      >
        <p class="font-medium">Fix {{ errors.length }} {{ errors.length === 1 ? 'thing' : 'things' }} to save:</p>
        <ul class="list-disc pl-5">
          <li v-for="error in errors" :key="error">{{ error }}</li>
        </ul>
      </div>

      <ConnectionKindPicker v-if="isNew" v-model="kind" class="mb-6" />

      <fieldset class="mb-6">
        <legend class="mb-2.5 text-title font-semibold text-text">{{ urlField ? 'Where it is' : 'Name' }}</legend>
        <div ref="titleField">
          <AppField v-slot="{ fieldId, describedBy }" label="Title" required :error="submitted ? titleError : null">
            <AppInput
              :id="fieldId"
              v-model="title"
              :described-by="describedBy"
              data-testid="connection-title"
              :placeholder="TITLE_EXAMPLE[kind]"
            />
          </AppField>
        </div>

        <AppField v-if="urlField" v-slot="{ fieldId, describedBy }" :label="urlField.title" required :error="submitted ? urlError : null">
          <AppInput
            :id="fieldId"
            v-model="baseUrl"
            :described-by="describedBy"
            mono
            data-testid="connection-url"
            :placeholder="urlField.placeholder"
          />
        </AppField>

        <ConnectionRootPathField v-if="takesRootPath" :key="kind" v-model="rootPath" :kind="kind" />

        <AppField v-if="proxyHint" v-slot="{ fieldId, describedBy }" label="Proxy URL" optional :hint="proxyHint">
          <AppInput
            :id="fieldId"
            v-model="proxyUrl"
            :described-by="describedBy"
            mono
            data-testid="connection-proxy"
            placeholder="http://proxy.example.com:8080"
          />
        </AppField>

        <div v-if="takesSelfSigned">
          <AppCheckbox
            v-model="acceptSelfSigned"
            described-by="self-signed-hint"
            label="Accept a self-signed certificate"
            data-testid="connection-accept-self-signed"
          />
          <p id="self-signed-hint" class="mt-1 pl-[26px] text-caption text-text-subtle">Skips verifying it, so only for a host you trust.</p>
        </div>
      </fieldset>

      <fieldset v-if="isNew" class="mb-6">
        <legend class="text-title font-semibold text-text">How it signs in</legend>
        <p class="mb-3 mt-1 text-small text-text-subtle">You can add this later. It stays in this machine’s credential store.</p>
        <AppField
          v-slot="{ fieldId }"
          :label="credentialField.title"
          optional
          :hint="credentialField.hint ?? undefined"
          :error="submitted ? credentialError : null"
        >
          <ConnectionCredentialInput :id="fieldId" v-model="credential" />
        </AppField>
      </fieldset>

      <fieldset v-if="isNew" class="mb-6" data-testid="sheet-sharing">
        <legend class="text-title font-semibold text-text">Who can use it</legend>
        <p v-if="bindToProject" class="mt-1 text-small text-text-muted" data-testid="sheet-bind-note">
          It will be shared with {{ sharedCompanyNames.join(', ') }} and bound to {{ bindToProject }}.
        </p>
        <template v-else>
          <p class="mb-3 mt-1 text-small text-text-subtle">
            Only projects of these companies can bind it. A bound project gets the whole connection, and can be narrowed later.
          </p>
          <ConnectionCompanyPicker v-model="companyIds" :companies="companies">
            <template #chosen="{ company }">
              <ConnectionProjectPicker
                v-model="projectIds"
                :company-name="company.name"
                :projects="bindableProjects(consoleStore.projects, company.id)"
              />
            </template>
          </ConnectionCompanyPicker>
          <p v-if="!companyIds.length" class="mt-1.5 text-caption text-warn" data-testid="sheet-unshared-note">
            Not shared yet. No project can use it.
          </p>
        </template>
      </fieldset>
      <p v-else class="mb-6 text-small text-text-muted">
        Who can use it is changed in
        <button type="button" class="focus-ring cursor-pointer rounded-key text-text underline underline-offset-[3px]" data-testid="sheet-edit-companies" @click="emit('editCompanies')">
          Edit companies</button
        >.
      </p>

      <details class="group border-t border-border" :open="submitted && !!labelError">
        <summary class="focus-ring flex h-11 cursor-pointer list-none items-center gap-2 rounded-key text-small font-medium text-text-muted hover:text-text">
          <svg viewBox="0 0 16 16" class="size-3 text-text-subtle transition-transform duration-(--motion-quick) group-open:rotate-90" fill="none" aria-hidden="true">
            <path d="m6.5 4 4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          Name in sessions
        </summary>
        <AppField
          v-slot="{ fieldId, describedBy }"
          class="mt-1"
          label="Short name"
          optional
          :hint="`What a session passes to reach it, such as ${kind === 'KUBERNETES' ? '--context' : '--connection'} ${slug || 'platform'}. Made from the title when left empty.`"
          :error="submitted ? labelError : null"
        >
          <AppInput
            :id="fieldId"
            v-model="label"
            :described-by="describedBy"
            mono
            data-testid="connection-label"
            :placeholder="slug || 'platform'"
          />
        </AppField>
      </details>
    </form>

    <footer class="flex items-center justify-end gap-2 border-t border-border bg-canvas px-6 py-3.5">
      <AppButton size="sm" variant="ghost" class="max-sm:min-h-11" @click="emit('close')">Cancel</AppButton>
      <AppButton size="sm" variant="primary" class="max-sm:min-h-11" :loading="isRunning" data-testid="save-connection" @click="save">
        {{ isNew ? `Create ${CONNECTION_KIND_NOUN[kind]}` : 'Save' }}
      </AppButton>
    </footer>
  </AppDialog>
</template>
