import { defineStore } from 'pinia'
import { ref } from 'vue'
import { createEntry, deleteEntry, fetchEntries, updateEntry } from '@/features/knowledge/api/entries.api'
import type { Entry, EntryInput } from '@/features/knowledge/model/entry'
import type { KnowledgeEntryId, ProjectId, ProjectSectionId } from '@/model/branded'

/**
 * The "Where to find it" entries of the projects the console has opened. A list is read when its
 * project is opened and again after every write and whenever its pages change.
 */
export const useKnowledgeEntriesStore = defineStore('knowledgeEntries', () => {
  const byProject = ref<Readonly<Record<string, readonly Entry[]>>>({})

  function entriesOf(projectId: ProjectId): readonly Entry[] {
    return byProject.value[projectId] ?? []
  }

  function entriesOnPage(projectId: ProjectId, sectionId: ProjectSectionId): readonly Entry[] {
    return entriesOf(projectId).filter((entry) => entry.sectionId === sectionId)
  }

  async function load(projectId: ProjectId): Promise<void> {
    const entries = await fetchEntries(projectId)
    byProject.value = { ...byProject.value, [projectId]: entries }
  }

  async function create(projectId: ProjectId, input: EntryInput): Promise<void> {
    await createEntry(projectId, input)
    await load(projectId)
  }

  async function update(projectId: ProjectId, id: KnowledgeEntryId, input: EntryInput): Promise<void> {
    await updateEntry(id, input)
    await load(projectId)
  }

  async function remove(projectId: ProjectId, id: KnowledgeEntryId): Promise<void> {
    await deleteEntry(id)
    await load(projectId)
  }

  async function applyEvent(projectId: ProjectId): Promise<void> {
    if (projectId in byProject.value) await load(projectId)
  }

  return { entriesOf, entriesOnPage, load, create, update, remove, applyEvent }
})
