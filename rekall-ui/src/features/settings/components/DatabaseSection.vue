<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import DatabaseFolderField from '@/features/settings/components/DatabaseFolderField.vue'
import RestartingOverlay from '@/features/settings/components/RestartingOverlay.vue'
import { fetchDatabaseStatus, forgetDatabase, renameDatabase } from '@/features/settings/api/settings.api'
import { useDatabaseSetup } from '@/features/settings/composables/useDatabaseSetup'
import { useToastStore } from '@/stores/toast.store'
import type { DatabaseEntry, DatabaseStatus } from '@/features/settings/model/settings'

const toast = useToastStore()
const { phase, error, switchTo } = useDatabaseSetup()

const status = ref<DatabaseStatus | null>(null)
const loading = ref(true)
const addingNew = ref(false)
const addingNewIsBusy = ref(false)
const switchingId = ref<string | null>(null)
const editingId = ref<string | null>(null)
const savingRename = ref(false)
const editingLabel = ref('')
const editingInput = ref<HTMLInputElement | null>(null)
const forgetting = ref<DatabaseEntry | null>(null)

const previewingPath = ref<DatabaseEntry | null>(null)
const pathPreviewStyle = ref<Record<string, string>>({})
const PATH_PREVIEW_WIDTH = 420

function openPathPreview(event: MouseEvent | FocusEvent, entry: DatabaseEntry): void {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const left = Math.min(Math.max(12, rect.left), window.innerWidth - PATH_PREVIEW_WIDTH - 12)
  pathPreviewStyle.value = { top: `${rect.bottom + 6}px`, left: `${left}px` }
  previewingPath.value = entry
}

function closePathPreview(): void {
  previewingPath.value = null
}

async function load(): Promise<void> {
  loading.value = true
  try {
    status.value = await fetchDatabaseStatus()
  } catch (caught) {
    toast.notifyError(caught)
  } finally {
    loading.value = false
  }
}

async function onSwitch(entry: DatabaseEntry): Promise<void> {
  switchingId.value = entry.id
  await switchTo(entry)
  switchingId.value = null
}

async function beginRename(entry: DatabaseEntry): Promise<void> {
  editingId.value = entry.id
  editingLabel.value = entry.label
  await nextTick()
  editingInput.value?.focus()
  editingInput.value?.select()
}

async function saveRename(): Promise<void> {
  if (!editingId.value || !editingLabel.value.trim() || savingRename.value) return
  savingRename.value = true
  try {
    await renameDatabase(editingId.value, editingLabel.value.trim())
    editingId.value = null
    await load()
  } catch (caught) {
    toast.notifyError(caught)
  } finally {
    savingRename.value = false
  }
}

async function confirmForget(): Promise<void> {
  if (!forgetting.value) return
  try {
    await forgetDatabase(forgetting.value.id)
    forgetting.value = null
    await load()
    toast.notify('Forgotten. The database file itself was not touched.')
  } catch (caught) {
    toast.notifyError(caught)
  }
}

onMounted(load)
</script>

<template>
  <FormPanel title="Database" aria-label="Databases" data-testid="database-section">
    <div class="p-5">

      <Transition name="route-pane" @leave="(_element, done) => done()">
        <RestartingOverlay v-if="phase === 'restarting'" key="restarting" />

        <div v-else-if="loading" key="loading" class="space-y-2" aria-hidden="true">
          <div class="skeleton h-14 rounded-control" />
          <div class="skeleton h-14 rounded-control" />
        </div>

        <div v-else-if="status" key="ready">
          <Transition name="fade-quick" @leave="(_element, done) => done()">
            <p v-if="error" class="mb-3 text-small text-danger" role="alert">{{ error }}</p>
          </Transition>

          <ul class="space-y-2">
            <li
              v-for="entry in status.databases"
              :key="entry.id"
              class="rounded-control border px-3.5 py-3 transition-colors duration-(--motion-quick)"
              :class="entry.active ? 'selected-row border-accent-deep' : 'border-border bg-canvas'"
              data-testid="database-row"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <template v-if="editingId === entry.id">
                      <input
                        :ref="(el) => (editingInput = el as HTMLInputElement | null)"
                        v-model="editingLabel"
                        aria-label="Rename database"
                        class="focus-ring h-7 w-full max-w-[220px] rounded-control border border-border bg-canvas px-2 text-body text-text"
                        @keydown.enter="saveRename"
                        @keydown.esc.stop="editingId = null"
                      />
                      <AppButton size="sm" variant="ghost" :loading="savingRename" @click="saveRename">Save</AppButton>
                      <AppButton size="sm" variant="ghost" :disabled="savingRename" @click="editingId = null">Cancel</AppButton>
                    </template>
                    <template v-else>
                      <span class="truncate text-body font-medium text-text">{{ entry.label }}</span>
                      <button
                        type="button"
                        class="focus-ring shrink-0 rounded-key text-caption text-text-subtle underline decoration-dotted transition-colors duration-(--motion-quick) hover:text-text"
                        @click="beginRename(entry)"
                      >
                        rename
                      </button>
                    </template>
                    <AppBadge v-if="entry.active" tone="accent" dot>In use</AppBadge>
                    <AppBadge v-else-if="!entry.reachable" tone="danger">Unreachable</AppBadge>
                  </div>
                  <p
                    class="mt-1 truncate font-mono text-caption text-text-subtle"
                    tabindex="0"
                    @mouseenter="openPathPreview($event, entry)"
                    @mouseleave="closePathPreview"
                    @focus="openPathPreview($event, entry)"
                    @blur="closePathPreview"
                  >
                    {{ entry.path }}
                  </p>
                </div>
                <div class="flex shrink-0 items-center gap-1.5">
                  <AppButton
                    v-if="!entry.active && entry.reachable"
                    size="sm"
                    variant="secondary"
                    :loading="switchingId === entry.id"
                    :disabled="phase === 'submitting'"
                    @click="onSwitch(entry)"
                  >
                    Switch
                  </AppButton>
                  <AppButton
                    v-if="!entry.active"
                    size="sm"
                    variant="danger-quiet"
                    :disabled="phase === 'submitting'"
                    @click="forgetting = entry"
                  >
                    Forget
                  </AppButton>
                </div>
              </div>
            </li>
          </ul>

          <div class="mt-4">
            <Transition name="disclosure" @leave="(_element, done) => done()">
              <AppButton v-if="!addingNew" key="add-trigger" variant="ghost" size="sm" @click="addingNew = true">
                + Add another database
              </AppButton>
              <DatabaseFolderField
                v-else
                key="add-form"
                autofocus
                cancellable
                submit-label="Add database"
                @cancel="addingNew = false"
                @busy="addingNewIsBusy = $event"
              />
            </Transition>
          </div>
        </div>

        <div v-else key="error" class="flex flex-col items-start gap-3 text-small text-text-subtle">
          <p>Couldn't load the database list.</p>
          <AppButton size="sm" variant="secondary" @click="load">Retry</AppButton>
        </div>
      </Transition>


      <Teleport to="body">
        <Transition name="popover">
          <div
            v-if="previewingPath"
            class="pointer-events-none fixed z-(--z-toast) max-w-[420px] rounded-control border border-border-strong bg-surface-raised px-2.5 py-1.5 font-mono text-caption break-all text-text shadow-modal"
            :style="pathPreviewStyle"
            role="tooltip"
          >
            {{ previewingPath.path }}
          </div>
        </Transition>
      </Teleport>

      <Transition name="dialog">
        <AppConfirm
          v-if="forgetting"
          :title="`Forget ${forgetting.label}?`"
          body="This only removes it from Rekall's list. The database file itself is untouched, and can be added back later by pointing at the same folder again."
          :blast="forgetting.path"
          confirm-label="Forget"
          @cancel="forgetting = null"
          @confirm="confirmForget"
        />
      </Transition>
    </div>
  </FormPanel>
</template>
