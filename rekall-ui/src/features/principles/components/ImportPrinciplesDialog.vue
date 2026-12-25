<script setup lang="ts">
import { computed, onMounted, useTemplateRef, watch } from 'vue'
import ImportComparison from './ImportComparison.vue'
import ImportFileTray from './ImportFileTray.vue'
import ImportOutcome from './ImportOutcome.vue'
import ImportPlaceList from './ImportPlaceList.vue'
import ImportRefusal from './ImportRefusal.vue'
import ImportStrata from './ImportStrata.vue'
import SheetGlyph from './SheetGlyph.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import DialogCloseKey from '@/components/ui/DialogCloseKey.vue'
import { useFileDrop } from '@/features/principles/composables/useFileDrop'
import { usePrincipleImport } from '@/features/principles/composables/usePrincipleImport'
import {
  bringsNothing,
  countStates,
  differencesIn,
  entriesOf,
  importPlaces,
  wouldChange
} from '@/features/principles/lib/principle-import'
import { createdNames, differenceHeading, planWords, plural } from '@/features/principles/lib/principle-import-copy'
import type { Project } from '@/features/catalog/model/catalog'

const props = defineProps<{ project: Pick<Project, 'id' | 'title'> }>()

const emit = defineEmits<{ close: [] }>()

const { phase, overwriteIds, importing, read, chooseAnother, takeFromFile, start } = usePrincipleImport(props.project.id)

const fileField = useTemplateRef<HTMLInputElement>('fileField')
const contents = useTemplateRef<HTMLElement>('contents')
const footer = useTemplateRef<HTMLElement>('footer')

const choosing = computed(() => phase.value.kind === 'choosing' || phase.value.kind === 'refused')
const { over, onDragover, onDragleave, onDrop } = useFileDrop(
  () => choosing.value,
  (files) => void read(files)
)

const refusal = computed(() => (phase.value.kind === 'refused' ? phase.value : null))
const fileName = computed(() => ('fileName' in phase.value ? phase.value.fileName : null))
const preview = computed(() => ('preview' in phase.value ? phase.value.preview : null))
const failure = computed(() => (phase.value.kind === 'previewing' ? phase.value.failure : null))
const outcome = computed(() => (phase.value.kind === 'done' ? phase.value.result : null))
const nothing = computed(() => phase.value.kind === 'previewing' && bringsNothing(phase.value.preview))
const deciding = computed(() => (phase.value.kind === 'previewing' && !nothing.value) || importing.value)
const settled = computed(() => nothing.value || outcome.value !== null)

const places = computed(() => (preview.value ? importPlaces(preview.value, props.project.title) : []))
const counts = computed(() => countStates(entriesOf(places.value)))
const total = computed(() => entriesOf(places.value).length)
const differences = computed(() => differencesIn(places.value))
const created = computed(() => (preview.value ? createdNames(preview.value) : []))
const beyond = computed(() => places.value.filter((place) => place.beyondFile > 0))
const changes = computed(() => preview.value !== null && wouldChange(preview.value, overwriteIds.value))
const stage = computed(() => {
  if (outcome.value) return 'done'
  if (importing.value) return 'importing'
  return nothing.value ? 'nothing' : 'preview'
})

const line = computed(() => {
  if (choosing.value) return 'One file at a time.'
  if (phase.value.kind === 'reading') return 'Reading…'
  if (importing.value) return `Writing ${plural(total.value, 'principle')}. All of them, or none.`
  if (settled.value || !preview.value) return ''
  if (!changes.value) return 'Nothing changes unless you take something from the file.'
  return planWords(counts.value, overwriteIds.value.length, props.project.title, preview.value.principlesAfter)
})

function joinerBefore(index: number): string {
  if (index === 0) return ''
  return index === created.value.length - 1 ? ' and ' : ', '
}

function choose(): void {
  fileField.value?.click()
}

function pick(event: Event): void {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  void read(files)
}

function dismiss(): void {
  if (!importing.value) emit('close')
}

function focusPhase(): void {
  if (importing.value) return
  const reading = phase.value.kind === 'previewing' && !nothing.value && !failure.value
  const lead = reading ? contents.value : footer.value?.querySelector<HTMLElement>('[data-lead]')
  lead?.focus({ preventScroll: true })
}

onMounted(focusPhase)
watch(() => phase.value.kind, focusPhase, { flush: 'post' })
watch(outcome, () => contents.value?.scrollTo?.({ top: 0 }), { flush: 'post' })
</script>

<template>
  <AppDialog
    label="Import principles"
    panel-class="@container/transfer flex max-w-[820px] flex-col"
    panel-testid="import-dialog"
    :dismissible="!importing"
    return-focus
    @dismiss="dismiss"
    @dragover="onDragover"
    @dragleave="onDragleave"
    @drop="onDrop"
  >
    <header class="flex shrink-0 items-start gap-3 border-b border-border py-3.5 pl-5 pr-3.5">
      <div class="min-w-0 flex-1">
        <h2 class="text-heading font-semibold text-text">Import principles</h2>
        <p class="mt-0.5 text-small text-text-subtle">
          Into {{ project.title }}.<template v-if="!importing && !settled"> Nothing is written until you press Import.</template>
        </p>
      </div>
      <DialogCloseKey :class="importing && 'invisible'" :disabled="importing" @click="dismiss" />
    </header>

    <input
      ref="fileField"
      type="file"
      class="hidden"
      accept=".json,application/json"
      tabindex="-1"
      aria-hidden="true"
      data-testid="import-file"
      @change="pick"
    />

    <div ref="contents" class="contents-pane min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none" tabindex="-1">
      <template v-if="choosing">
        <ImportRefusal v-if="refusal" :key="`${refusal.fileName} ${refusal.message}`" :file-name="refusal.fileName" :message="refusal.message" />
        <ImportFileTray :over="over" :compact="refusal !== null" @choose="choose" />
      </template>

      <template v-else>
        <div class="file-line">
          <SheetGlyph class="landed size-6 text-text-muted" stroke-width="1.3" />
          <span class="file-words">
            <code>{{ fileName }}</code>
            <small v-if="preview">from the project <b>{{ preview.projectTitle }}</b></small>
          </span>
          <AppButton
            v-if="phase.kind === 'previewing'"
            size="sm"
            variant="quiet"
            data-testid="import-another"
            @click="chooseAnother"
          >
            Choose another
          </AppButton>
        </div>

        <template v-if="!preview">
          <div class="mb-3 mt-11 flex gap-2.5" aria-hidden="true">
            <span v-for="share in [8, 3, 6, 7]" :key="share" class="skeleton h-5.5 rounded-key" :style="{ flexGrow: share }" />
          </div>
          <p class="text-caption text-text-subtle" role="status">Comparing it with the principles here…</p>
        </template>

        <template v-else>
          <ImportStrata :places="places" :overwrite-ids="overwriteIds" :stage="stage" />

          <div v-if="nothing" class="mt-5" data-testid="import-nothing">
            <h3 class="text-title font-semibold text-text">Nothing new in this file</h3>
            <p class="mt-1 max-w-[62ch]">
              {{ total === 1 ? 'Its principle is' : `All ${total} principles are` }} already here with the same text, and {{ project.title }} already follows
              {{ total === 1 ? 'it' : 'them' }}. There is nothing to import.
            </p>
          </div>

          <ImportOutcome
            v-if="outcome"
            :project-title="project.title"
            :places="places"
            :preview="preview"
            :result="outcome"
            :overwrite-ids="overwriteIds"
          />

          <div v-if="deciding" :inert="importing">
            <p v-if="created.length > 0" class="mt-3 text-small" data-testid="import-creates">
              Creates <span v-for="(entry, index) in created" :key="entry.noun">{{ joinerBefore(index) }}the {{ entry.noun }} <b>{{ entry.names }}</b></span>.
            </p>
            <p v-for="place in beyond" :key="place.key" class="mt-1 text-small" :data-testid="`import-beyond-${place.key}`">
              {{ place.name }} here holds <b>{{ place.beyondFile }} more</b> {{ place.beyondFile === 1 ? 'principle. It' : 'principles. They' }} will apply to
              {{ project.title }} too, because {{ place.name }} is taken whole.
            </p>

            <section v-if="differences.length > 0" class="mt-6.5" data-testid="import-differences">
              <h3 class="text-title font-semibold text-text">{{ differenceHeading(differences) }}</h3>
              <p class="mb-3.5 mt-px text-caption text-text-subtle">{{ differences.every((difference) => difference.textDiffers) ? 'The text here' : 'What is here' }} stays unless you take the file’s.</p>
              <div class="grid gap-5">
                <ImportComparison
                  v-for="difference in differences"
                  :key="difference.id"
                  :difference="difference"
                  :taken="overwriteIds.includes(difference.id)"
                  @take="takeFromFile(difference.id, $event)"
                />
              </div>
            </section>

            <section class="mt-6.5">
              <h3 class="text-title font-semibold text-text">Everything in the file</h3>
              <p class="mb-2.5 mt-px text-caption text-text-subtle">From general to specific. Open a principle to read it.</p>
              <ImportPlaceList :places="places" :project-title="project.title" />
            </section>
          </div>
        </template>
      </template>
    </div>

    <footer ref="footer" class="flex min-h-[53px] shrink-0 flex-wrap items-center gap-3 border-t border-border bg-canvas px-5 py-3">
      <p v-if="failure" :key="failure.message" class="failure" role="alert" data-testid="import-failure">
        <svg class="mt-0.5 size-3.5 shrink-0 text-danger" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 4L21 19H3zM12 10v4M12 16.6v.1" />
        </svg>
        <span v-if="failure.answered">
          <b>The import failed and nothing was written.</b> {{ failure.message }} Your choices are still here.
        </span>
        <span v-else><b>Rekall did not confirm the import.</b> Trying again is safe: it writes everything or nothing. Your choices are still here.</span>
      </p>
      <p v-else class="min-w-0 flex-1 text-small tabular-nums" role="status" data-testid="import-line">{{ line }}</p>

      <div class="ml-auto flex gap-2">
        <template v-if="choosing">
          <AppButton size="sm" variant="ghost" data-testid="import-cancel" @click="dismiss">Cancel</AppButton>
          <AppButton size="sm" :variant="over ? 'secondary' : 'primary'" data-lead data-testid="import-choose" @click="choose">Choose a file</AppButton>
        </template>
        <AppButton v-else-if="phase.kind === 'reading'" size="sm" variant="ghost" data-lead data-testid="import-stop" @click="chooseAnother">Cancel</AppButton>
        <AppButton v-else-if="nothing" size="sm" data-lead data-testid="import-close" @click="dismiss">Close</AppButton>
        <AppButton v-else-if="outcome" size="sm" variant="primary" data-lead data-testid="import-done" @click="dismiss">Done</AppButton>
        <template v-else>
          <AppButton v-if="!importing" size="sm" variant="ghost" data-testid="import-cancel" @click="dismiss">Cancel</AppButton>
          <AppButton size="sm" variant="primary" data-lead :disabled="!changes" :loading="importing" data-testid="import-submit" @click="start">
            {{ importing ? 'Importing' : failure ? 'Try again' : 'Import' }}
          </AppButton>
        </template>
      </div>
    </footer>
  </AppDialog>
</template>

<style scoped>
.contents-pane {
  padding: 18px 20px 22px;
}

.contents-pane b,
.failure b {
  color: var(--color-text);
  font-weight: 600;
}

.file-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 11px;
  min-height: 34px;
  margin-bottom: 18px;
}

.file-words {
  display: grid;
  flex: 1 1 60%;
  gap: 1px;
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--color-text);
}

.file-words small {
  color: var(--color-text-subtle);
  font-size: var(--text-small);
}

.file-words small b {
  font-weight: 500;
}

.landed {
  animation: landing var(--motion-slow) var(--ease-enter);
}

.failure {
  display: flex;
  flex: 1 1 60%;
  gap: 8px;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: var(--text-small);
  animation: given-back var(--motion-move) var(--ease-enter);
}

@keyframes landing {
  from {
    opacity: 0;
    transform: translateY(-16px);
  }
}

@keyframes given-back {
  from {
    opacity: 0;
    transform: translateY(18px);
  }
}

@container transfer (width < 37.5rem) {
  .contents-pane {
    padding-inline: 14px;
  }
}
</style>
