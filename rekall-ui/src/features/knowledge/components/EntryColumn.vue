<script setup lang="ts">
import { onUnmounted, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import type { SelectOption } from '@/components/ui/AppSelect.vue'
import EntryCard from '@/features/knowledge/components/EntryCard.vue'
import EntryForm from '@/features/knowledge/components/EntryForm.vue'
import { useEntryEditor } from '@/features/knowledge/composables/useEntryEditor'
import type { Entry } from '@/features/knowledge/model/entry'
import type { KnowledgeEntryId, ProjectId, ProjectSectionId } from '@/model/branded'

/** Where to find what one page describes, beside its text. */
const props = defineProps<{
  projectId: ProjectId
  sectionId: ProjectSectionId
  entries: readonly Entry[]
  markedId: KnowledgeEntryId | null
  pages: readonly SelectOption[]
  connections: readonly SelectOption[]
}>()

const emit = defineEmits<{ editing: [open: boolean] }>()

const { editing, errors, saving, add, edit, cancel, save } = useEntryEditor(() => props.projectId)

watch(() => props.sectionId, cancel)
watch(editing, (open) => emit('editing', open !== null))
onUnmounted(() => emit('editing', false))
</script>

<template>
  <section class="@container" aria-label="Where to find it" data-testid="entry-column">
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-small font-semibold text-text-muted">Where to find it</h3>
      <AppButton size="sm" variant="ghost" data-testid="entry-add" @click="add(sectionId)">
        <svg class="size-3" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M7 2.5v9M2.5 7h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        Add entry
      </AppButton>
    </div>
    <Transition name="disclosure" @leave="(_element, done) => done()">
      <EntryForm
        v-if="editing"
        :key="editing.id ?? 'new'"
        class="my-2 rounded-control border border-border-strong bg-surface-raised p-3"
        :draft="editing.draft"
        :adding="editing.id === null"
        :pages="pages"
        :connections="connections"
        :errors="errors"
        :saving="saving"
        @submit="save"
        @cancel="cancel"
      />
    </Transition>
    <ul v-if="entries.length" class="mt-1">
      <EntryCard v-for="entry in entries" :key="entry.id" :entry="entry" :marked="entry.id === markedId" @edit="edit(entry)" />
    </ul>
    <p v-else class="px-1.5 py-2 text-small text-text-subtle" data-testid="entry-column-empty">
      Nothing yet. Add the URL, command or path where this can be seen.
    </p>
  </section>
</template>
