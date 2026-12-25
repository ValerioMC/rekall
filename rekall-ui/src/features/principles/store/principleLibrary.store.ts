import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  createPrincipleSet,
  createPrincipleTopic,
  createSetPrinciple,
  deletePrinciple,
  deletePrincipleSet,
  deletePrincipleTopic,
  fetchPrincipleSets,
  fetchPrincipleTopics,
  movePrincipleSet,
  reorderPrincipleTopics,
  updatePrinciple,
  updatePrincipleSet,
  updatePrincipleTopic
} from '@/features/principles/api/principles.api'
import type {
  LibraryPrinciple,
  PrincipleInput,
  PrincipleRecord,
  PrincipleSet,
  PrincipleSetInput,
  PrincipleTopic,
  PrincipleTopicInput
} from '@/features/principles/model/principles'
import { languagesOf } from '@/features/principles/lib/principle-library'
import type { PrincipleId, PrincipleSetId, PrincipleTopicId } from '@/model/branded'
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

  async function moveSet(id: PrincipleSetId, parentId: PrincipleSetId | null): Promise<PrincipleSet> {
    const moved = await movePrincipleSet(id, parentId)
    sets.value = replaceById(sets.value, moved)
    return moved
  }

  async function createTopic(input: PrincipleTopicInput): Promise<PrincipleTopic> {
    const created = await createPrincipleTopic(input)
    topics.value = upsertById(topics.value, created, 'last')
    return created
  }

  async function updateTopic(id: PrincipleTopicId, input: PrincipleTopicInput): Promise<PrincipleTopic> {
    const updated = await updatePrincipleTopic(id, input)
    topics.value = replaceById(topics.value, updated)
    return updated
  }

  async function reorderTopics(topicIds: readonly PrincipleTopicId[]): Promise<void> {
    topics.value = await reorderPrincipleTopics(topicIds)
  }

  async function removeTopic(id: PrincipleTopicId, moveTo: PrincipleTopicId): Promise<void> {
    await deletePrincipleTopic(id, moveTo)
    await load()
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
        createdAt: created.updatedAt,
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
    moveSet,
    createTopic,
    updateTopic,
    reorderTopics,
    removeTopic,
    createPrinciple,
    savePrinciple,
    removePrinciple,
    setById
  }
})
