<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppField from '@/components/ui/AppField.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppModeToggle from '@/components/ui/AppModeToggle.vue'
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import { formatCount, principleSaveNotice } from '@/features/principles/lib/principle-copy'
import {
  PRINCIPLE_BODY_MAX,
  PRINCIPLE_TITLE_MAX,
  type LibraryPrinciple,
  type PrincipleSet
} from '@/features/principles/model/principles'

const props = defineProps<{
  set: PrincipleSet
  principle: LibraryPrinciple | null
  mode: 'write' | 'read'
  draftTitle: string
  draftBody: string
  dirty: boolean
  saving: boolean
}>()

const emit = defineEmits<{
  'update:mode': [mode: 'write' | 'read']
  'update:draftTitle': [title: string]
  'update:draftBody': [body: string]
  save: []
  cancelEdit: []
  deletePrinciple: []
}>()

const isCreating = computed(() => props.principle === null)
const usedBy = computed(() =>
  props.principle ? props.principle.usedBy : props.set.usedBy.filter((use) => use.adoptsSet)
)
const notice = computed(() => principleSaveNotice(usedBy.value))
const bodyLength = computed(() => props.draftBody.length)
const overLimit = computed(() => bodyLength.value > PRINCIPLE_BODY_MAX)
const canSave = computed(() => props.draftTitle.trim().length > 0 && !overLimit.value && (isCreating.value || props.dirty))

const heading = computed(() => (isCreating.value ? 'New principle' : props.principle?.title ?? ''))
const metaLine = computed(() => {
  if (isCreating.value) return props.set.name
  const chars = props.principle?.bodyMarkdown.length ?? 0
  return `${props.set.name} · ${formatCount(chars)} characters`
})
</script>

<template>
  <section class="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas" :aria-label="heading">
    <header class="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-border px-6 py-4">
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-heading font-semibold tracking-[-0.015em] text-text" data-testid="principle-heading">
          {{ heading }}
        </h2>
        <p class="mt-1 text-small text-text-muted">{{ metaLine }}</p>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <AppModeToggle
          v-if="!isCreating"
          :model-value="mode"
          testid-prefix="principle-mode"
          @update:model-value="emit('update:mode', $event)"
        />
        <AppButton
          v-if="!isCreating"
          size="icon"
          variant="danger-quiet"
          aria-label="Delete principle"
          title="Delete principle"
          data-testid="principle-delete"
          @click="emit('deletePrinciple')"
        >
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v5M13.5 10.5v5" />
          </svg>
        </AppButton>
      </div>
    </header>

    <div class="flex min-h-0 flex-1 overflow-hidden @max-[52rem]/principles:flex-col @max-[52rem]/principles:overflow-y-auto">
      <div class="min-h-0 min-w-0 flex-1 overflow-y-auto px-6 py-5 @max-[52rem]/principles:overflow-visible">
        <Transition name="fade-quick" @leave="(_element, done) => done()">
          <div v-if="mode === 'write' || isCreating" key="write" class="flex min-h-full flex-col gap-4">
            <AppField label="Title" required>
              <template #default="{ fieldId }">
                <AppInput
                  :id="fieldId"
                  :model-value="draftTitle"
                  placeholder="How to…"
                  :maxlength="PRINCIPLE_TITLE_MAX"
                  data-testid="principle-title-input"
                  @update:model-value="emit('update:draftTitle', $event)"
                />
              </template>
            </AppField>

            <div class="flex min-h-0 flex-1 flex-col gap-1.5">
              <span class="text-caption font-medium text-text-muted">Text, in markdown</span>
              <div class="min-h-[340px] flex-1">
                <AppMarkdownEditor
                  :model-value="draftBody"
                  height="380px"
                  placeholder="State the rule, then why, then an example."
                  @update:model-value="emit('update:draftBody', $event)"
                />
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <div class="min-w-0 flex-1">
                <p
                  class="font-mono text-caption tabular-nums"
                  :class="overLimit ? 'text-danger' : 'text-text-subtle'"
                  data-testid="principle-char-count"
                >
                  {{ formatCount(bodyLength) }} of {{ formatCount(PRINCIPLE_BODY_MAX) }} characters
                </p>
                <p v-if="notice" class="mt-0.5 text-caption text-text-muted" data-testid="principle-save-notice">
                  {{ notice }}
                </p>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <AppButton size="md" variant="ghost" data-testid="principle-cancel" @click="emit('cancelEdit')">
                  Cancel
                </AppButton>
                <AppButton
                  size="md"
                  variant="primary"
                  :disabled="!canSave"
                  :loading="saving"
                  title="Save (⌘S)"
                  data-testid="principle-save"
                  @click="emit('save')"
                >
                  Save
                </AppButton>
              </div>
            </div>
          </div>

          <div v-else key="read" class="min-h-0">
            <AppMarkdownEditor :model-value="principle?.bodyMarkdown ?? ''" readonly />
          </div>
        </Transition>
      </div>

      <aside
        class="w-64 shrink-0 overflow-y-auto border-l border-border bg-surface px-4 py-5 @max-[52rem]/principles:w-full @max-[52rem]/principles:overflow-visible @max-[52rem]/principles:border-l-0 @max-[52rem]/principles:border-t"
        aria-label="Projects using this principle"
      >
        <h3 class="mb-3 text-caption font-semibold uppercase tracking-wide text-text-subtle">Used by</h3>
        <div v-if="usedBy.length > 0" class="space-y-1">
          <RouterLink
            v-for="use in usedBy"
            :key="use.projectId"
            :to="`/projects/${use.projectId}/principles`"
            class="focus-ring flat-control-feedback flex items-center gap-2 rounded-control px-2.5 py-2 text-small transition-colors duration-(--motion-quick) hover:bg-surface-hover"
            :data-testid="`principle-used-by-${use.projectId}`"
          >
            <span class="min-w-0 flex-1 truncate font-medium text-text">{{ use.projectTitle }}</span>
            <span class="shrink-0 text-caption text-text-subtle">
              {{ use.adoptsSet ? 'Adopts the set' : 'Picked' }}
            </span>
            <svg class="size-3.5 shrink-0 text-text-subtle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </RouterLink>
        </div>
        <p v-else class="text-small text-text-subtle">No project uses this principle yet.</p>
      </aside>
    </div>
  </section>
</template>
