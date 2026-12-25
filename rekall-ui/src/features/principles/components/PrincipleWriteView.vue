<script setup lang="ts">
import { computed, ref } from 'vue'
import MoveConfirm from './MoveConfirm.vue'
import PrincipleEditor from './PrincipleEditor.vue'
import ProjectReceivers from './ProjectReceivers.vue'
import { ApiError } from '@/api/client'
import { moveImpact, receiversOf } from '@/features/principles/lib/move-impact'
import type { PlaceGroup } from '@/features/principles/lib/places'
import { changesOf, type PrincipleDraft } from '@/features/principles/lib/principle-changes'
import type { LibraryPrinciple, PrincipleInput, PrincipleSet, PrincipleTopic } from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { asPrincipleSetId, type PrincipleId, type PrincipleSetId, type PrincipleTopicId } from '@/model/branded'
import { useToastStore } from '@/stores/toast.store'

const props = defineProps<{
  /** The principle being rewritten and where it is filed; both null for a new one. */
  set: PrincipleSet | null
  principle: LibraryPrinciple | null
  preset: { readonly setId: PrincipleSetId | null; readonly topicId: PrincipleTopicId | null }
  topics: readonly PrincipleTopic[]
  places: readonly PlaceGroup[]
}>()

const emit = defineEmits<{
  cancel: []
  dirty: [dirty: boolean]
  saved: [setId: PrincipleSetId, principleId: PrincipleId]
}>()

const store = usePrincipleLibraryStore()
const toast = useToastStore()
const saving = ref(false)
const titleError = ref<string | null>(null)
const moving = ref<{ readonly to: PrincipleSet; readonly draft: PrincipleDraft } | null>(null)

const initial = computed<PrincipleDraft>(() => ({
  title: props.principle?.title ?? '',
  bodyMarkdown: props.principle?.bodyMarkdown ?? '',
  setId: props.set?.id ?? props.preset.setId,
  topicId: props.principle?.topicId ?? props.preset.topicId
}))

const impact = computed(() =>
  moving.value && props.principle && props.set ? moveImpact(props.principle, props.set, moving.value.to) : []
)

const movingTopic = computed(
  () => props.topics.find((topic) => topic.id === moving.value?.draft.topicId)?.name ?? ''
)

const chosenId = ref<string | null>(null)

const receivers = computed(() => {
  const target = store.setById(chosenId.value ? asPrincipleSetId(chosenId.value) : null)
  if (!target) return null
  const stays = props.set?.id === target.id ? props.principle : null
  return { from: target.name, lines: receiversOf(target, stays) }
})

function receiversHeading(count: number): string {
  if (count === 0) return 'No project receives it'
  return count === 1 ? '1 project receives it' : `${count} projects receive it`
}

async function persist(work: () => Promise<{ setId: PrincipleSetId; id: PrincipleId }>, notice: string): Promise<void> {
  saving.value = true
  titleError.value = null
  try {
    const written = await work()
    toast.notify(notice)
    emit('dirty', false)
    emit('saved', written.setId, written.id)
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) titleError.value = error.message
    else toast.notifyError(error)
  } finally {
    saving.value = false
  }
}

function create(draft: PrincipleDraft): Promise<void> {
  const setId = asPrincipleSetId(draft.setId ?? '')
  return persist(async () => {
    const input: PrincipleInput = {
      title: draft.title.trim(),
      bodyMarkdown: draft.bodyMarkdown,
      ...(draft.topicId ? { topicId: draft.topicId } : {})
    }
    const created = await store.createPrinciple(setId, input)
    return { setId, id: created.id }
  }, 'Principle created.')
}

function rewrite(set: PrincipleSet, principle: LibraryPrinciple, draft: PrincipleDraft): Promise<void> {
  const changes = changesOf(principle, set.id, draft)
  return persist(async () => {
    await store.savePrinciple(set.id, principle.id, changes)
    return { setId: changes.setId ?? set.id, id: principle.id }
  }, 'Principle saved.')
}

function save(draft: PrincipleDraft): void {
  if (!props.principle || !props.set) {
    void create(draft)
    return
  }
  const to = draft.setId !== props.set.id ? store.setById(asPrincipleSetId(draft.setId ?? '')) : null
  if (to) {
    moving.value = { to, draft }
    return
  }
  void rewrite(props.set, props.principle, draft)
}

function acceptMove(): void {
  const move = moving.value
  moving.value = null
  if (move && props.set && props.principle) void rewrite(props.set, props.principle, move.draft)
}
</script>

<template>
  <div data-testid="principle-write-view">
    <PrincipleEditor
      :creating="principle === null"
      :initial="initial"
      :places="places"
      :topics="topics"
      :title-error="titleError"
      :saving="saving"
      @retitle="titleError = null"
      @place="chosenId = $event"
      @dirty="emit('dirty', $event)"
      @cancel="emit('cancel')"
      @save="save"
    >
      <template #aside>
        <ProjectReceivers
          v-if="receivers"
          :heading="receiversHeading(receivers.lines.length)"
          :hint="`From ${receivers.from}, at their next session.`"
          :lines="receivers.lines"
        />
      </template>
    </PrincipleEditor>

    <Transition name="dialog">
      <MoveConfirm
        v-if="moving && set && principle"
        :title="principle.title"
        :from="set.name"
        :to="moving.to.name"
        :topic="movingTopic"
        :lines="impact"
        :busy="saving"
        @cancel="moving = null"
        @confirm="acceptMove"
      />
    </Transition>
  </div>
</template>
