<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import MoveMenu, { type MoveTarget } from './MoveMenu.vue'
import PrincipleReader from './PrincipleReader.vue'
import ProjectReceivers from './ProjectReceivers.vue'
import TopicLayers, { type TopicLayer } from './TopicLayers.vue'
import { leftOutLines, receiversOf } from '@/features/principles/lib/move-impact'
import type { PlaceGroup } from '@/features/principles/lib/places'
import { kindOf, setsOf } from '@/features/principles/lib/principle-library'
import type {
  LibraryPrinciple,
  PrincipleLanguage,
  PrincipleSet,
  PrincipleTopic
} from '@/features/principles/model/principles'
import { asPrincipleSetId, type PrincipleSetId, type PrincipleTopicId } from '@/model/branded'

const props = defineProps<{
  general: PrincipleSet | null
  language: PrincipleLanguage
  set: PrincipleSet
  principle: LibraryPrinciple
  topics: readonly PrincipleTopic[]
  places: readonly PlaceGroup[]
}>()

const emit = defineEmits<{
  edit: []
  delete: []
  move: [target: MoveTarget]
  write: [setId: PrincipleSetId, topicId: PrincipleTopicId]
}>()

const topicName = computed(() => props.topics.find((topic) => topic.id === props.principle.topicId)?.name ?? '')
const tags = computed(() => [
  props.language.language.name,
  ...(props.set.parentId ? [props.set.name] : []),
  topicName.value
])
const receivers = computed(() => receiversOf(props.set, props.principle))
const leftOut = computed(() => leftOutLines(props.set, props.principle))

const layered = computed(() => [
  ...(props.general && !props.language.language.general ? [props.general] : []),
  ...setsOf(props.language)
])

const layers = computed((): TopicLayer[] =>
  layered.value.map((set) => ({
    id: set.id,
    name: set.name,
    kind: kindOf(set),
    principles: set.principles.filter((principle) => principle.topicId === props.principle.topicId)
  }))
)

const heading = computed(() => {
  const count = receivers.value.length
  if (count === 0) return 'No project uses it'
  return `Used by ${count} ${count === 1 ? 'project' : 'projects'}`
})
</script>

<template>
  <div data-testid="principle-read-view">
    <p class="mb-2.5 flex flex-wrap items-center gap-1.5 text-small text-text-subtle">
      <RouterLink :to="{ name: 'principles' }" class="focus-ring rounded-key hover:text-text">All principles</RouterLink>
      <span aria-hidden="true">›</span>
      <RouterLink :to="{ name: 'principles', params: { setId: language.language.id } }" class="focus-ring rounded-key hover:text-text" data-testid="read-crumb-language">
        {{ language.language.name }}
      </RouterLink>
      <template v-if="set.parentId">
        <span aria-hidden="true">›</span>
        <RouterLink :to="{ name: 'principles', params: { setId: set.id } }" class="focus-ring rounded-key hover:text-text">{{ set.name }}</RouterLink>
      </template>
      <span aria-hidden="true">›</span>
      <span>{{ topicName }}</span>
    </p>

    <div class="split">
      <PrincipleReader
        :title="principle.title"
        :body-markdown="principle.bodyMarkdown"
        :updated-at="principle.updatedAt"
        :tags="tags"
        @edit="emit('edit')"
        @delete="emit('delete')"
      >
        <template #actions>
          <MoveMenu
            :places="places"
            :topics="topics"
            :set-id="set.id"
            :topic-id="principle.topicId"
            :label="`Move ${principle.title}`"
            trigger-class="flat-control-feedback inline-flex h-8 items-center gap-2 rounded-control px-3.5 text-body text-text-muted hover:key-slate hover:text-text"
            @move="emit('move', $event)"
          >
            <span aria-hidden="true">→</span> Move to…
          </MoveMenu>
        </template>
      </PrincipleReader>

      <aside class="flex min-w-0 flex-col gap-3.5">
        <ProjectReceivers :heading="heading" :lines="receivers" />
        <ProjectReceivers v-if="leftOut.length > 0" heading="Left out by" :lines="leftOut" />
        <TopicLayers
          :topic="topicName"
          :layers="layers"
          :current-id="principle.id"
          @write="emit('write', asPrincipleSetId($event), principle.topicId)"
        />
      </aside>
    </div>
  </div>
</template>

<style scoped>
.split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  align-items: start;
  gap: 20px;
}

@container principles (width < 70rem) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
