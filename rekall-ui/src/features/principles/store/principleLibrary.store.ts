import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  createPrincipleSet,
  createSetPrinciple,
  deletePrinciple,
  deletePrincipleSet,
  fetchPrincipleSets,
  fetchPrincipleTopics,
  updatePrinciple,
  updatePrincipleSet
} from '@/features/principles/api/principles.api'
import type {
  LibraryPrinciple,
  PrincipleInput,
  PrincipleRecord,
  PrincipleSet,
  PrincipleSetInput,
  PrincipleTopic
} from '@/features/principles/model/principles'
import { languagesOf } from '@/features/principles/lib/principle-library'
import type { PrincipleId, PrincipleSetId } from '@/model/branded'
import { replaceById, upsertById } from '@/stores/console/rows'

/** The library's languages, frameworks, topics and principles, kept in step with the server. */
export const usePrincipleLibraryStore = defineStore('principle-library', () => {
  const sets = ref<PrincipleSet[]>([])
  const topics = ref<PrincipleTopic[]>([])
  const languages = computed(() => languagesOf(sets.value))
  const loaded = ref(false)
  const loading = ref(false)

  async function load(): Promise<void> {
    loading.value = true
    try {
      const [nextSets, nextTopics] = await Promise.all([fetchPrincipleSets(), fetchPrincipleTopics()])
      sets.value = nextSets
      topics.value = nextTopics
      loaded.value = true
    } finally {
      loading.value = false
    }
  }

  async function createSet(input: PrincipleSetInput): Promise<PrincipleSet> {
    const created = await createPrincipleSet(input)
    sets.value = upsertById(sets.value, created, 'last')
    return created
  }

  async function updateSet(id: PrincipleSetId, input: PrincipleSetInput): Promise<PrincipleSet> {
    const updated = await updatePrincipleSet(id, input)
    sets.value = replaceById(sets.value, updated)
    return updated
  }

  async function removeSet(id: PrincipleSetId): Promise<void> {
    await deletePrincipleSet(id)
    sets.value = sets.value.filter((set) => set.id !== id)
  }

  async function createPrinciple(setId: PrincipleSetId, input: PrincipleInput): Promise<PrincipleRecord> {
    const created = await createSetPrinciple(setId, input)
    const owner = sets.value.find((set) => set.id === setId)
    if (owner) {
      const entry: LibraryPrinciple = {
        id: created.id,
        topicId: created.topicId,
        title: created.title,
        bodyMarkdown: created.bodyMarkdown,
        updatedAt: created.updatedAt,
        usedBy: owner.usedBy.filter((use) => use.adoptsSet),
        leftOutBy: []
      }
      sets.value = replaceById(sets.value, {
        ...owner,
        principles: upsertById(owner.principles, entry, 'last')
      })
    }
    return created
  }

  async function savePrinciple(
    setId: PrincipleSetId,
    id: PrincipleId,
    input: PrincipleInput
  ): Promise<PrincipleRecord> {
    const updated = await updatePrinciple(id, input)
    if (input.setId && input.setId !== setId) {
      await load()
      return updated
    }
    const owner = sets.value.find((set) => set.id === setId)
    const existing = owner?.principles.find((principle) => principle.id === id)
    if (owner && existing) {
      const next: LibraryPrinciple = {
        ...existing,
        topicId: updated.topicId,
        title: updated.title,
        bodyMarkdown: updated.bodyMarkdown,
        updatedAt: updated.updatedAt
      }
      sets.value = replaceById(sets.value, {
        ...owner,
        principles: replaceById(owner.principles, next)
      })
    }
    return updated
  }

  async function removePrinciple(setId: PrincipleSetId, id: PrincipleId): Promise<void> {
    await deletePrinciple(id)
    const owner = sets.value.find((set) => set.id === setId)
    if (owner) {
      sets.value = replaceById(sets.value, {
        ...owner,
        principles: owner.principles.filter((principle) => principle.id !== id)
      })
    }
  }

  function setById(id: PrincipleSetId | null): PrincipleSet | null {
    if (!id) return null
    return sets.value.find((set) => set.id === id) ?? null
  }

  return {
    sets,
    topics,
    languages,
    loaded,
    loading,
    load,
    createSet,
    updateSet,
    removeSet,
    createPrinciple,
    savePrinciple,
    removePrinciple,
    setById
  }
})
