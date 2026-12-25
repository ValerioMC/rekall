<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import CompanyMark from '@/components/ui/CompanyMark.vue'
import ConnectionProjectBinder from '@/features/connection/components/ConnectionProjectBinder.vue'
import ConnectionStateGlyph from '@/features/connection/components/ConnectionStateGlyph.vue'
import ConnectionTargetPath from '@/features/connection/components/ConnectionTargetPath.vue'
import ConnectionUnbindButton from '@/features/connection/components/ConnectionUnbindButton.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { TARGET_WORDS } from '@/features/connection/lib/connection-fields'
import { bindableProjects, bindingsOfCompany, plural, projectsOf, usesByProject } from '@/features/connection/lib/connection-impact'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useConsoleStore } from '@/stores/console.store'
import type { ConnectionDetail, ConnectionProject } from '@/features/connection/model/connection'
import type { CompanyId } from '@/model/branded'

/**
 * Who a connection is shared with, as one tree: each company, and under it the projects that bind
 * the connection with their target. A company's project is bound here and unbound here; a company
 * cannot stop sharing while one still binds it, which the companies dialog says.
 */
const props = defineProps<{ detail: ConnectionDetail | null }>()
const emit = defineEmits<{ editCompanies: [] }>()

const COLUMNS = 'grid grid-cols-[minmax(116px,0.55fr)_minmax(110px,0.6fr)_minmax(0,1fr)_72px] items-center gap-x-4 pl-7'

const store = useConnectionsStore()
const consoleStore = useConsoleStore()
const { run } = useAsyncAction()
const companyBinding = ref<CompanyId | null>(null)

const groups = computed(() =>
  (props.detail?.companies ?? []).map((company) => ({
    company,
    logoImageVersion: consoleStore.companies.find((known) => known.id === company.id)?.logoImageVersion ?? null,
    uses: usesByProject(bindingsOfCompany(props.detail!, company.id)),
    projects: bindableProjects(consoleStore.projects, company.id)
  }))
)

const heading = computed(() => {
  const count = projectsOf(props.detail?.projects ?? []).length
  if (!props.detail) return 'Used by'
  return count ? `Used by ${plural(count, 'project')}` : 'Used by no project yet'
})

async function unbind(binding: ConnectionProject): Promise<void> {
  const detail = props.detail
  if (!detail) return
  await run(() => store.unbindProject(detail.id, binding), `${binding.title} no longer uses ${detail.title}`)
}
</script>

<template>
  <section data-testid="sharing-panel">
    <header class="mb-1.5 flex items-center justify-between gap-3">
      <h3 class="text-title font-semibold text-text" data-testid="sharing-heading">{{ heading }}</h3>
      <AppButton size="sm" :disabled="!detail" data-testid="edit-companies" @click="emit('editCompanies')">Edit companies</AppButton>
    </header>

    <div v-if="!detail" class="skeleton h-16 rounded-control" aria-hidden="true" />
    <p v-else-if="!groups.length" class="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-border py-3.5 text-small text-text-subtle" data-testid="sharing-none">
      <span class="inline-flex items-center gap-1.5 text-caption font-medium text-warn">
        <ConnectionStateGlyph state="missing" />
        Not shared with any company
      </span>
      No project can bind it until a company is added.
    </p>
    <template v-else>
      <div v-if="detail.projects.length" class="min-h-8 border-b border-border text-caption text-text-subtle" :class="COLUMNS">
        <span>Project</span>
        <span>Name in sessions</span>
        <span>{{ TARGET_WORDS[detail.kind].column }}</span>
      </div>
      <ul>
        <li v-for="group in groups" :key="group.company.id" class="not-first:border-t not-first:border-border" data-testid="sharing-company">
          <div class="flex min-h-10 items-center gap-2.5 border-b border-border">
            <CompanyMark :company-id="group.company.id" :name="group.company.name" :image-version="group.logoImageVersion" :size="18" />
            <p class="min-w-0 flex-1 truncate text-body font-semibold text-text">{{ group.company.name }}</p>
            <AppButton
              v-if="companyBinding !== group.company.id"
              size="sm"
              variant="ghost"
              :disabled="!group.projects.length"
              :title="group.projects.length ? undefined : `${group.company.name} has no active project`"
              :aria-label="`Use ${detail.title} in a project of ${group.company.name}`"
              data-testid="bind-project"
              @click="companyBinding = group.company.id"
              >+ Project</AppButton
            >
          </div>
          <ConnectionProjectBinder
            v-if="companyBinding === group.company.id"
            class="mb-3"
            :connection-id="detail.id"
            :connection-title="detail.title"
            :kind="detail.kind"
            :credential-set="detail.credentialSetAt !== null"
            :base-url="detail.baseUrl"
            :root-path="detail.rootPath"
            :projects="group.projects"
            @close="companyBinding = null"
            @bound="companyBinding = null"
          />
          <p v-if="!group.uses.length" class="py-2.5 pl-7 text-small text-text-subtle" data-testid="sharing-unbound">
            {{ group.projects.length ? `No project of ${group.company.name} uses it yet.` : 'This company has no active project to use it.' }}
          </p>
          <ul v-else>
            <li v-for="use in group.uses" :key="use.project.projectId" class="not-first:border-t not-first:border-border">
              <div
                v-for="(binding, at) in use.bindings"
                :key="binding.bindingLabel"
                class="min-h-9 transition-colors duration-(--motion-quick) hover:bg-surface-raised has-[[role=group]]:bg-surface-raised"
                :class="COLUMNS"
                data-testid="sharing-binding"
              >
                <RouterLink
                  v-if="at === 0"
                  :to="`/projects/${binding.projectId}`"
                  class="focus-ring max-w-full justify-self-start truncate rounded-key text-body text-text underline-offset-[3px] hover:underline"
                  :title="binding.title"
                  >{{ binding.title }}</RouterLink
                >
                <span v-else class="sr-only">{{ binding.title }}</span>
                <span class="col-start-2 truncate font-mono text-caption text-anchor" :title="binding.bindingLabel">{{ binding.bindingLabel }}</span>
                <ConnectionTargetPath :kind="detail.kind" :target="binding.target" :root-path="detail.rootPath" />
                <ConnectionUnbindButton class="justify-self-end" :subject="binding.title" testid="unbind-binding" @confirm="unbind(binding)" />
              </div>
            </li>
          </ul>
        </li>
      </ul>
    </template>
  </section>
</template>
