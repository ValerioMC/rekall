<script setup lang="ts">
import { computed, onMounted, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import DialogCloseKey from '@/components/ui/DialogCloseKey.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import ExportItemPicker from '@/features/export/components/ExportItemPicker.vue'
import ExportOutcome from '@/features/export/components/ExportOutcome.vue'
import { useProjectExport } from '@/features/export/composables/useProjectExport'
import { exportFileUrl } from '@/features/export/api/project-export.api'
import { pageGroupsOf } from '@/features/export/lib/export-items'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { ExportSelection } from '@/features/export/model/project-export'

/** Export of one project: tick what goes in, choose PDF or Word, and the file downloads when it is written. */
const props = defineProps<{ project: Project; initial: ExportSelection }>()
const emit = defineEmits<{ close: [] }>()

const FORMATS = [
  { value: 'PDF', label: 'PDF' },
  { value: 'DOCX', label: 'Word' }
] as const

const sections = useProjectSectionsStore()
const components = useProjectComponentsStore()
const { run } = useAsyncAction()
const exporting = useProjectExport(props.project, props.initial)
const { format, selection, ticked, busy, phase } = exporting
const closeKey = useTemplateRef('closeKey')
const contents = useTemplateRef('contents')

const pageGroups = computed(() => pageGroupsOf(sections.contextsOf(props.project.id), sections.sectionsOf(props.project.id)))
const projectComponents = computed(() => components.componentsOf(props.project.id))
const blueprintEmpty = computed(() => (props.project.blueprintMarkdown ?? '').trim() === '')
const finished = computed(() => phase.value.kind === 'done')
const formatName = computed(() => (format.value === 'PDF' ? 'PDF' : 'Word'))
const failure = computed(() => (phase.value.kind === 'failed' ? phase.value : null))
const doneEntry = computed(() => (phase.value.kind === 'done' ? phase.value.entry : null))
const writing = computed(() => phase.value.kind === 'writing')

const statusLine = computed(() => {
  const current = phase.value
  if (current.kind === 'drawing') return `Drawing diagrams ${Math.min(current.finished + 1, current.total)} of ${current.total}`
  if (current.kind === 'writing') return `Writing the ${formatName.value}`
  if (current.kind === 'done') return 'Download started'
  if (ticked.value === 0) return 'Select at least one item.'
  return `${ticked.value} ${ticked.value === 1 ? 'item' : 'items'} selected`
})

function dismiss(): void {
  if (phase.value.kind === 'drawing') {
    exporting.cancel()
    return
  }
  if (!writing.value) emit('close')
}

onMounted(() => {
  closeKey.value?.focus()
  if (!sections.isLoaded(props.project.id)) void run(() => sections.load(props.project.id))
  void run(() => components.ensureLoaded(props.project.id))
})

watch(failure, (current) => {
  if (current && contents.value) contents.value.scrollTop = 0
})

watch(finished, (done) => {
  if (done) closeKey.value?.focus()
}, { flush: 'post' })
</script>

<template>
  <Teleport to="body">
    <AppDialog
      :label="`Export ${project.title}`"
      panel-class="flex max-w-xl flex-col"
      panel-testid="export-dialog"
      :dismissible="!writing"
      return-focus
      @dismiss="dismiss"
    >
      <header class="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3.5">
        <div class="min-w-0 flex-1">
          <h2 class="text-heading font-semibold text-text">Export project</h2>
          <p class="mt-0.5 truncate text-small text-text-subtle" :title="`${project.title} · ${project.companyName}`">
            {{ project.title }} · {{ project.companyName }}
          </p>
        </div>
        <DialogCloseKey ref="closeKey" :disabled="writing" @click="dismiss" />
      </header>

      <fieldset v-if="!finished" :disabled="busy" class="flex min-w-0 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-5 py-2.5">
        <span class="text-small font-medium text-text-muted" aria-hidden="true">Format</span>
        <SegmentedControl v-model="format" :options="FORMATS" label="File format" />
      </fieldset>

      <div ref="contents" class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
        <Transition name="route-pane" @leave="(_element, done) => done()">
          <div v-if="!finished" class="flex flex-col gap-4">
            <ExportOutcome v-if="failure" :entry="null" :failure="failure" />
            <ExportItemPicker
              :selection="selection"
              :blueprint-empty="blueprintEmpty"
              :page-groups="pageGroups"
              :components="projectComponents"
              :disabled="busy"
              @blueprint="exporting.setBlueprint($event)"
              @page="exporting.toggleSection($event)"
              @component="exporting.toggleComponent($event)"
              @pages="(ids, on) => exporting.setSections(ids, on)"
              @components="(ids, on) => exporting.setComponents(ids, on)"
            />
          </div>
          <ExportOutcome v-else :entry="doneEntry" :failure="null" />
        </Transition>
      </div>

      <footer class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-border bg-canvas px-5 py-3">
        <p class="text-small tabular-nums text-text-muted" role="status" data-testid="export-status">{{ statusLine }}</p>
        <div class="ml-auto flex flex-wrap items-center justify-end gap-2">
          <template v-if="finished">
            <RouterLink to="/exports" class="focus-ring rounded-control px-2 py-1 text-small text-text-muted hover:text-text" data-testid="export-open-page" @click="emit('close')">
              Go to Exports
            </RouterLink>
            <a
              v-if="doneEntry"
              :href="exportFileUrl(doneEntry.id)"
              :download="doneEntry.fileName"
              class="focus-ring key-slate inline-flex h-7 items-center rounded-control px-3 text-caption font-medium"
              data-testid="export-again"
            >
              Download again
            </a>
            <AppButton variant="primary" size="sm" data-testid="export-close" @click="emit('close')">Done</AppButton>
          </template>
          <template v-else>
            <AppButton variant="ghost" size="sm" :disabled="writing" data-testid="export-cancel" @click="dismiss">Cancel</AppButton>
            <AppButton variant="primary" size="sm" :disabled="ticked === 0" :loading="busy" data-testid="export-submit" @click="exporting.start()">
              {{ failure ? 'Try again' : `Export ${formatName}` }}
            </AppButton>
          </template>
        </div>
      </footer>
    </AppDialog>
  </Teleport>
</template>
