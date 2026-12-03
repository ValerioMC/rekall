<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import type { SelectOption } from '@/components/ui/AppSelect.vue'
import EntryForm from '@/features/knowledge/components/EntryForm.vue'
import EntryLedgerRow from '@/features/knowledge/components/EntryLedgerRow.vue'
import KnowledgeConfirmBar from '@/features/knowledge/components/KnowledgeConfirmBar.vue'
import ProjectPaneFrame from '@/features/project/components/ProjectPaneFrame.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useEntryEditor } from '@/features/knowledge/composables/useEntryEditor'
import { entriesMatching } from '@/features/knowledge/lib/entry-filter'
import { knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { useKnowledgeEntriesStore } from '@/features/knowledge/store/entries.store'
import type { Entry } from '@/features/knowledge/model/entry'
import type { ProjectSection } from '@/features/project/model/project-section'
import type { KnowledgeEntryId, ProjectId, ProjectSectionId } from '@/model/branded'

/** Where to find it, project wide: every entry in one filtered list, added, edited, moved and deleted in place. */
const props = defineProps<{
  projectId: ProjectId
  entries: readonly Entry[]
  sections: readonly ProjectSection[]
  connections: readonly SelectOption[]
}>()

const emit = defineEmits<{ editing: [open: boolean] }>()

const NO_PAGE = 'An entry belongs to a page. Write one first.'

const store = useKnowledgeEntriesStore()
const { run } = useAsyncAction()
const { editing, errors, saving, add, edit, cancel, save } = useEntryEditor(() => props.projectId)
const query = ref('')
const deletingId = ref<KnowledgeEntryId | null>(null)

const pageTitles = computed(() => new Map<ProjectSectionId, string>(props.sections.map((section) => [section.id, section.title])))
const pageOptions = computed<readonly SelectOption[]>(() => props.sections.map((section) => ({ value: section.id, label: section.title })))
const listed = computed(() => entriesMatching(props.entries, pageTitles.value, query.value))

function pagePath(entry: Entry): string {
  return knowledgePath(props.projectId, { view: 'page', pageId: entry.sectionId, history: false })
}

function startAdding(): void {
  const first = props.sections[0]
  if (!first) return
  deletingId.value = null
  add(first.id)
}

function startEditing(entry: Entry): void {
  deletingId.value = null
  edit(entry)
}

function askToDelete(entry: Entry): void {
  cancel()
  deletingId.value = entry.id
}

async function confirmDelete(entry: Entry): Promise<void> {
  deletingId.value = null
  await run(() => store.remove(props.projectId, entry.id), 'Entry deleted')
}

watch(editing, (open) => emit('editing', open !== null))
onUnmounted(() => emit('editing', false))
</script>

<template>
  <ProjectPaneFrame label="Where to find it" testid="entry-ledger" flush>
    <template #header>
      <div class="px-5 pb-3 pt-3.5">
        <h2 class="text-heading font-medium text-text">Where to find it</h2>
        <p class="mt-1 text-small text-text-subtle">Every address of the project: dashboards, clusters, pipelines, commands and paths.</p>
      </div>
      <div class="flex items-center gap-2.5 border-t border-border px-5 py-2.5">
        <label class="relative w-full max-w-[420px]">
          <span class="sr-only">Filter entries</span>
          <svg class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-text-subtle" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm3.6-1.4L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          </svg>
          <input
            v-model="query"
            type="search"
            autocomplete="off"
            spellcheck="false"
            placeholder="Filter by name, address, note or environment"
            class="field text-text h-(--spacing-control) w-full rounded-control pl-8 pr-2.5 text-body"
            data-testid="entry-filter"
          />
        </label>
        <span class="flex-1" />
        <span class="inline-flex" :title="sections.length ? undefined : NO_PAGE">
          <AppButton size="sm" :disabled="!sections.length" data-testid="ledger-add" @click="startAdding">
            <svg class="size-3" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M7 2.5v9M2.5 7h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            </svg>
            Add entry
          </AppButton>
        </span>
      </div>
    </template>
    <div class="@container">
      <Transition name="disclosure" @leave="(_element, done) => done()">
        <EntryForm
          v-if="editing && editing.id === null"
          class="border-b border-border-strong bg-surface-raised px-5 py-3.5"
          :draft="editing.draft"
          adding
          :pages="pageOptions"
          :connections="connections"
          :errors="errors"
          :saving="saving"
          @submit="save"
          @cancel="cancel"
        />
      </Transition>
      <div v-if="listed.length" role="table" aria-label="Where to find it entries">
        <div class="knowledge-ledger-row sticky top-0 z-10 min-h-8 border-b border-border bg-surface text-caption text-text-subtle" role="row">
          <span role="columnheader">Name</span>
          <span role="columnheader">Address</span>
          <span role="columnheader">Environment</span>
          <span class="hidden @[920px]:block" role="columnheader">Page</span>
          <span class="hidden @[920px]:block" role="columnheader">From</span>
          <span class="sr-only" role="columnheader">Actions</span>
        </div>
        <template v-for="entry in listed" :key="entry.id">
          <Transition name="disclosure" @leave="(_element, done) => done()">
            <EntryForm
              v-if="editing?.id === entry.id"
              class="border-b border-border-strong bg-surface-raised px-5 py-3.5"
              :draft="editing.draft"
              :adding="false"
              :pages="pageOptions"
              :connections="connections"
              :errors="errors"
              :saving="saving"
              @submit="save"
              @cancel="cancel"
            />
            <KnowledgeConfirmBar
              v-else-if="deletingId === entry.id"
              keep-label="Keep entry"
              confirm-label="Delete entry"
              @keep="deletingId = null"
              @confirm="confirmDelete(entry)"
            >
              Delete <b>{{ entry.name }}</b> from {{ pageTitles.get(entry.sectionId) }}?
            </KnowledgeConfirmBar>
            <EntryLedgerRow
              v-else
              :entry="entry"
              :page-title="pageTitles.get(entry.sectionId) ?? ''"
              :page-path="pagePath(entry)"
              @edit="startEditing(entry)"
              @delete="askToDelete(entry)"
            />
          </Transition>
        </template>
      </div>
      <p v-else-if="entries.length" class="px-5 py-10 text-center text-body text-text-muted" data-testid="ledger-no-match">
        Nothing matches <b>{{ query.trim() }}</b>. The filter reads names, addresses, notes, environments and pages.
      </p>
      <p v-else-if="!editing" class="px-5 py-10 text-center text-body text-text-muted" data-testid="ledger-empty">
        No entries yet. A session proposes them from the tasks it reads, or add one yourself.
      </p>
    </div>
  </ProjectPaneFrame>
</template>
