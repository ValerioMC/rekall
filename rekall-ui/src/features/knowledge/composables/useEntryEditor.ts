import { ref } from 'vue'
import { draftOf, missingFields, newEntryDraft, refusalOf, type EntryErrors } from '@/features/knowledge/lib/entry-draft'
import { useKnowledgeEntriesStore } from '@/features/knowledge/store/entries.store'
import { useToastStore } from '@/stores/toast.store'
import type { Entry, EntryInput } from '@/features/knowledge/model/entry'
import type { KnowledgeEntryId, ProjectId, ProjectSectionId } from '@/model/branded'

export interface EntryEditing {
  /** `null` for an entry being added. */
  readonly id: KnowledgeEntryId | null
  readonly draft: EntryInput
}

/** One entry form at a time: opened to add or edit, kept open with the reason when a save is refused. */
export function useEntryEditor(projectId: () => ProjectId) {
  const store = useKnowledgeEntriesStore()
  const toast = useToastStore()
  const editing = ref<EntryEditing | null>(null)
  const errors = ref<EntryErrors>({})
  const saving = ref(false)

  function open(next: EntryEditing | null): void {
    editing.value = next
    errors.value = {}
  }

  function add(sectionId: ProjectSectionId): void {
    open({ id: null, draft: newEntryDraft(sectionId) })
  }

  function edit(entry: Entry): void {
    open({ id: entry.id, draft: draftOf(entry) })
  }

  function cancel(): void {
    open(null)
  }

  async function save(input: EntryInput): Promise<void> {
    const target = editing.value
    if (!target || saving.value) return
    errors.value = missingFields(input)
    if (Object.keys(errors.value).length > 0) return
    saving.value = true
    try {
      if (target.id) await store.update(projectId(), target.id, input)
      else await store.create(projectId(), input)
      open(null)
      toast.notify(target.id ? 'Entry saved' : 'Entry added')
    } catch (failure) {
      errors.value = refusalOf(failure)
    } finally {
      saving.value = false
    }
  }

  return { editing, errors, saving, add, edit, cancel, save }
}
