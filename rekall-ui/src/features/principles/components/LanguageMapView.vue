<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import PrincipleMapGrid, { type DiscussedSpot } from './PrincipleMapGrid.vue'
import PrincipleTalkGlyph from './PrincipleTalkGlyph.vue'
import type { MoveTarget } from './MoveMenu.vue'
import AppButton from '@/components/ui/AppButton.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { languageLayers } from '@/features/principles/lib/language-layers'
import { formatProjectList } from '@/features/principles/lib/principle-copy'
import { projectsUsing } from '@/features/principles/lib/principle-library'
import { principleMap } from '@/features/principles/lib/principle-map'
import type { PlaceGroup } from '@/features/principles/lib/places'
import type { PrincipleLanguage, PrincipleTopic } from '@/features/principles/model/principles'
import { asPrincipleSetId, type PrincipleId, type PrincipleSetId, type PrincipleTopicId } from '@/model/branded'

const ALL = 'all'

const props = defineProps<{
  language: PrincipleLanguage
  topics: readonly PrincipleTopic[]
  focusedId: PrincipleSetId | null
  places: readonly PlaceGroup[]
  discussing: boolean
  waiting: boolean
  discussed: DiscussedSpot | null
  arrivedId: PrincipleId | null
}>()

const emit = defineEmits<{
  focus: [setId: PrincipleSetId | null]
  open: [setId: PrincipleSetId, principleId: PrincipleId]
  write: [setId: PrincipleSetId, topicId: PrincipleTopicId | null]
  discuss: [setId: PrincipleSetId, topicId: PrincipleTopicId | null]
  newFramework: []
  describe: []
  move: [setId: PrincipleSetId, principleId: PrincipleId, target: MoveTarget]
}>()

const layers = computed(() => languageLayers(props.language, props.focusedId))
const rows = computed(() => principleMap(layers.value, props.topics))

const general = computed(() => props.language.language.general)

const focusOptions = computed(() => [
  { value: ALL, label: 'All' },
  { value: props.language.language.id as string, label: props.language.language.name },
  ...props.language.frameworks.map((framework) => ({ value: framework.id as string, label: framework.name }))
])

const focus = computed({
  get: (): string => props.focusedId ?? ALL,
  set: (value: string) => emit('focus', value === ALL ? null : asPrincipleSetId(value))
})

const about = computed(() => {
  const description = props.language.language.description?.trim() ?? ''
  const sentence = description && !/[.!?]$/.test(description) ? `${description}.` : description
  const projects = projectsUsing(props.language)
  const used = projects.length === 0 ? 'No project uses it yet.' : `Used by ${formatProjectList(projects)}.`
  return `${sentence} ${used}`.trim()
})

const here = computed(() => props.focusedId ?? props.language.language.id)
</script>

<template>
  <div data-testid="language-map">
    <div class="flex flex-wrap items-start gap-x-4 gap-y-2.5">
      <div class="min-w-0 flex-[1_1_320px]">
        <p class="flex flex-wrap items-center gap-1.5 text-small text-text-subtle">
          <RouterLink :to="{ name: 'principles' }" class="focus-ring rounded-key hover:text-text" data-testid="map-crumb">
            All principles
          </RouterLink>
          <span aria-hidden="true">›</span>
          <span>{{ language.language.name }}</span>
        </p>
        <h2 class="text-heading font-medium tracking-[-0.015em] text-text">{{ language.language.name }}</h2>
        <p data-testid="map-about">{{ about }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <SegmentedControl v-if="language.frameworks.length > 0" v-model="focus" :options="focusOptions" label="Focus" size="sm" />
        <AppButton v-if="general" variant="ghost" data-testid="map-describe" @click="emit('describe')">
          <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3" /></svg>
          Edit description
        </AppButton>
        <AppButton v-else variant="ghost" data-testid="map-new-framework" @click="emit('newFramework')">
          <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          New framework
        </AppButton>
        <AppButton variant="secondary" data-testid="map-write" @click="emit('write', here, null)">
          <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3" /></svg>
          Write a principle
        </AppButton>
        <AppButton
          v-if="!discussing"
          :variant="waiting ? 'secondary' : 'primary'"
          title="Talk a rule over with a session"
          data-testid="principles-new"
          @click="emit('discuss', here, null)"
        >
          <PrincipleTalkGlyph />
          New principle
        </AppButton>
      </div>
    </div>

    <p v-if="general" class="mb-2 mt-3.5 text-caption text-text-subtle" data-testid="map-general-note">
      Every language and framework adds to these. Where one of them says something else on a topic, it wins.
    </p>
    <p v-else-if="layers.length > 1" class="mb-2 mt-3.5 flex items-center gap-2.5 text-caption text-text-subtle">
      <span>{{ language.language.name }}</span>
      <span class="direction" aria-hidden="true" />
      <span>Its frameworks. Where two disagree, the one further right wins.</span>
    </p>

    <PrincipleMapGrid
      :class="general || layers.length > 1 ? '' : 'mt-4'"
      :layers="layers"
      :rows="rows"
      :focused-id="focusedId"
      :places="places"
      :discussed="discussed"
      :arrived-id="arrivedId"
      discussable
      @discuss="(setId, topicId) => emit('discuss', asPrincipleSetId(setId), topicId)"
      @move="(setId, principleId, target) => emit('move', asPrincipleSetId(setId), principleId, target)"
      @open="(setId, principleId) => emit('open', asPrincipleSetId(setId), principleId)"
      @add="(setId, topicId) => emit('write', asPrincipleSetId(setId), topicId)"
    />
  </div>
</template>

<style scoped>
.direction {
  position: relative;
  flex: 0 1 120px;
  height: 1px;
  background: var(--color-border-field);
}

.direction::after {
  content: '';
  position: absolute;
  right: 0;
  top: -3px;
  width: 6px;
  height: 6px;
  border-top: 1px solid var(--color-border-field);
  border-right: 1px solid var(--color-border-field);
  transform: rotate(45deg);
}
</style>
