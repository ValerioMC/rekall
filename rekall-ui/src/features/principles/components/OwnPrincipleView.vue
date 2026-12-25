<script setup lang="ts">
import { computed, ref } from 'vue'
import PrincipleEditor from './PrincipleEditor.vue'
import PrincipleReader from './PrincipleReader.vue'
import PromoteDialog from './PromoteDialog.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConflictField } from '@/features/principles/composables/useConflictField'
import type { PlaceGroup } from '@/features/principles/lib/places'
import { countByTopic } from '@/features/principles/lib/places'
import type { PrincipleDraft } from '@/features/principles/lib/principle-changes'
import { OWN_LAYER } from '@/features/principles/lib/project-layers'
import type {
  PrincipleLanguage,
  PrincipleTopic,
  PrincipleView
} from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { useProjectPrinciplesStore } from '@/features/principles/store/projectPrinciples.store'
import type { PrincipleSetId, PrincipleTopicId, ProjectId } from '@/model/branded'

const props = defineProps<{
  projectId: ProjectId
  projectTitle: string
  /** Null writes a new one. */
  principle: PrincipleView | null
  own: readonly PrincipleView[]
  editing: boolean
  /** The topic of the square a new one was opened from. */
  topicId: PrincipleTopicId | null
  topics: readonly PrincipleTopic[]
  languages: readonly PrincipleLanguage[]
}>()

const emit = defineEmits<{ edit: []; close: []; written: []; dirty: [dirty: boolean] }>()

const projectStore = useProjectPrinciplesStore()
const libraryStore = usePrincipleLibraryStore()
const { run, isRunning } = useAsyncAction()
const { conflict, saving, attempt } = useConflictField()

const promoting = ref<PrincipleDraft | null>(null)
const deleting = ref(false)

const places = computed((): PlaceGroup[] => [
  {
    id: OWN_LAYER,
    name: props.projectTitle,
    columns: [{ id: OWN_LAYER, name: `${props.projectTitle}’s own`, kind: 'own', counts: countByTopic(props.own) }]
  }
])
const initial = computed(
  (): PrincipleDraft => ({
    title: props.principle?.title ?? '',
    bodyMarkdown: props.principle?.bodyMarkdown ?? '',
    setId: OWN_LAYER,
    topicId: props.principle?.topicId ?? props.topicId
  })
)
const hint = computed(() => {
  const topic = props.principle ? null : props.topics.find((entry) => entry.id === props.topicId)
  const stays = 'Not shared: it stays in this project.'
  return topic ? `Opened from the empty place under ${topic.name}. ${stays}` : stays
})

function done(): void {
  emit('dirty', false)
  emit('written')
}

async function save(draft: PrincipleDraft): Promise<void> {
  if (!draft.topicId) return
  const input = { title: draft.title.trim(), bodyMarkdown: draft.bodyMarkdown, topicId: draft.topicId }
  const existing = props.principle
  const saved = existing
    ? await attempt(() => projectStore.updateOwn(props.projectId, existing.id, input), 'Principle saved.')
    : await attempt(() => projectStore.createOwn(props.projectId, input), 'Principle added.')
  if (saved) done()
}

function askPromotion(draft: PrincipleDraft): void {
  conflict.value = null
  promoting.value = draft
}

function promoteStored(): void {
  if (!props.principle) return
  const { title, bodyMarkdown, topicId } = props.principle
  askPromotion({ title, bodyMarkdown, topicId, setId: null })
}

async function promote(setId: PrincipleSetId, topicId: PrincipleTopicId): Promise<void> {
  const draft = promoting.value
  const existing = props.principle
  if (!draft || !existing) return
  const input = { title: draft.title.trim(), bodyMarkdown: draft.bodyMarkdown, topicId, setId }
  const moved = await attempt(() => projectStore.updateOwn(props.projectId, existing.id, input), 'Moved into the library.')
  if (!moved) return
  promoting.value = null
  await run(() => libraryStore.load())
  done()
  emit('close')
}

async function remove(): Promise<void> {
  const existing = props.principle
  if (!existing) return
  const removed = await run(async () => {
    await projectStore.removeOwn(props.projectId, existing.id)
    return true
  }, 'Principle deleted.')
  deleting.value = false
  if (removed) emit('close')
}
</script>

<template>
  <div data-testid="own-principle">
    <p class="mb-2.5">
      <button type="button" class="focus-ring cursor-pointer rounded-key text-small text-text-subtle hover:text-text" data-testid="own-back" @click="emit('close')">
        ‹ What applies to {{ projectTitle }}
      </button>
    </p>

    <PrincipleEditor
      v-if="editing || !principle"
      :key="principle?.id ?? 'new'"
      :creating="!principle"
      :initial="initial"
      :places="places"
      :topics="topics"
      :title-error="promoting ? null : conflict"
      :saving="saving && !promoting"
      :heading="principle ? 'Edit principle' : `New principle of ${projectTitle}`"
      :hint="hint"
      :footnote="`Only ${projectTitle} receives it, from its next session.`"
      :promotable="principle !== null && languages.length > 0"
      @save="save"
      @promote="askPromotion"
      @cancel="emit('close')"
      @dirty="emit('dirty', $event)"
      @retitle="conflict = null"
    />
    <PrincipleReader
      v-else
      :title="principle.title"
      :body-markdown="principle.bodyMarkdown"
      :tags="[`${projectTitle}’s own`, principle.topic]"
      @edit="emit('edit')"
      @delete="deleting = true"
    >
      <template #actions>
        <AppButton v-if="languages.length > 0" data-testid="own-promote" @click="promoteStored">Move to the library…</AppButton>
      </template>
    </PrincipleReader>

    <Teleport to="body">
      <Transition name="dialog">
        <PromoteDialog
          v-if="promoting"
          :languages="languages"
          :topics="topics"
          :topic-id="promoting.topicId ?? topics[0]!.id"
          :title="promoting.title"
          :project-id="projectId"
          :project-title="projectTitle"
          :error="conflict"
          :sending="saving"
          @retarget="conflict = null"
          @cancel="promoting = null"
          @confirm="promote"
        />
      </Transition>
      <Transition name="dialog">
        <AppConfirm
          v-if="deleting && principle"
          :title="`Delete ${principle.title}?`"
          :body="`This principle leaves ${projectTitle}. This cannot be undone.`"
          :blast="`${projectTitle} loses it from its next session.`"
          confirm-label="Delete principle"
          :busy="isRunning"
          @cancel="deleting = false"
          @confirm="remove"
        />
      </Transition>
    </Teleport>
  </div>
</template>
