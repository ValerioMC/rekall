<script setup lang="ts">
import { computed, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import AppButton from '@/components/ui/AppButton.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { sessionTitle } from '@/common/format/session-title'
import { preferredProvider } from '@/common/config/session-launch'
import DiscussionFrame from '@/features/chat/components/DiscussionFrame.vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { DiscussionPreset } from '@/features/principles/composables/usePrincipleDiscussion'
import {
  OWN_PLACE,
  discussableProjects,
  ideaLimit,
  lastWorkedProject,
  placeOptions,
  type DiscussedPlace,
  type DiscussionStart
} from '@/features/principles/lib/principle-discussion'
import { asPrincipleSetId, asPrincipleTopicId, asProjectId, type PrincipleTopicId, type ProjectId } from '@/model/branded'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { useConsoleStore } from '@/stores/console.store'

const LET_SESSION_SUGGEST = 'Let the session suggest'

const props = defineProps<{ preset: DiscussionPreset; backLabel: string; launching: boolean; primary: boolean }>()
const idea = defineModel<string>('idea', { required: true })

const emit = defineEmits<{ start: [asked: DiscussionStart]; close: []; write: [] }>()

const { languages, topics } = storeToRefs(usePrincipleLibraryStore())
const { projects, tasks } = storeToRefs(useConsoleStore())
const { terminals } = storeToRefs(useTerminalStore())

const id = useId()
const field = useTemplateRef<HTMLTextAreaElement>('field')
const chosenProjectId = ref<ProjectId | null>(null)
const place = ref<DiscussedPlace | null>(props.preset.setId)
const topicId = ref<PrincipleTopicId | null>(props.preset.topicId)

const provider = preferredProvider()
const open = computed(() => discussableProjects(projects.value))
const project = computed(
  () => open.value.find((candidate) => candidate.id === chosenProjectId.value) ?? lastWorkedProject(projects.value, tasks.value)
)
const projectOptions = computed(() => [
  ...open.value.map((candidate) => ({ value: candidate.id, label: candidate.title })),
  ...projects.value
    .filter((candidate) => !candidate.repoFolder && candidate.status !== 'ARCHIVED')
    .map((candidate) => ({ value: candidate.id, label: `${candidate.title} (no folder set)`, disabled: true }))
])
const folderless = computed(() => projects.value.find((candidate) => !candidate.repoFolder && candidate.status !== 'ARCHIVED') ?? null)
const settingsPath = computed(() => (folderless.value ? `/projects/${folderless.value.id}/settings` : '/projects'))
const occupying = computed(
  () => terminals.value.find((session) => session.live && session.taskId === null && session.projectId === project.value?.id) ?? null
)
const places = computed(() => placeOptions(languages.value, project.value?.title ?? null))
const topicOptions = computed(() => topics.value.map((topic) => ({ value: topic.id, label: topic.name })))
const fromSquare = computed(
  () => props.preset.topicId !== null && place.value === props.preset.setId && topicId.value === props.preset.topicId
)
const limit = computed(() => ideaLimit(place.value))
const tooLong = computed(() => idea.value.trim().length > limit.value)
const ready = computed(() => idea.value.trim().length > 0 && !tooLong.value && project.value !== null)

function choosePlace(value: string): void {
  if (value === OWN_PLACE) place.value = OWN_PLACE
  else place.value = value ? asPrincipleSetId(value) : null
}

function start(): void {
  if (!ready.value || !project.value) return
  emit('start', { projectId: project.value.id, idea: idea.value, place: place.value, topicId: topicId.value })
}

watch(
  () => props.preset,
  (preset) => {
    place.value = preset.setId
    topicId.value = preset.topicId
    field.value?.focus()
  }
)

onMounted(() => field.value?.focus())
</script>

<template>
  <DiscussionFrame
    class="max-h-full"
    title="New principle"
    :back-label="backLabel"
    close-label="Close"
    close-hint="Close (Alt+Esc)"
    data-testid="principle-start"
    @close="emit('close')"
  >
    <template #subject>
      <p class="mt-1 text-small text-text-muted">Say the idea. A session works out the wording and the place with you.</p>
    </template>

    <form :id="`${id}-form`" class="min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-[18px]" @submit.prevent="start">
      <div class="mb-5">
        <label :for="`${id}-idea`" class="mb-1.5 flex items-center text-small font-medium text-text-muted">What should the rule say?</label>
        <textarea
          :id="`${id}-idea`"
          ref="field"
          v-model="idea"
          class="field block w-full resize-y rounded-control px-3 py-2 text-body leading-relaxed text-text"
          rows="4"
          required
          :maxlength="limit"
          :aria-describedby="`${id}-idea-hint`"
          placeholder="Say it roughly, in your own words"
          data-testid="principle-idea"
          @keydown.enter.meta.prevent="start"
          @keydown.enter.ctrl.prevent="start"
        />
        <p v-if="tooLong" :id="`${id}-idea-hint`" class="mt-1.5 text-caption text-danger" role="alert">
          Shorten it to {{ limit }} characters to start.
        </p>
        <p v-else :id="`${id}-idea-hint`" class="mt-1.5 text-caption text-text-subtle">
          If the library already covers it, the session offers to sharpen that principle instead.
        </p>
      </div>

      <div class="mb-5">
        <label :for="`${id}-project`" class="mb-1.5 flex items-center text-small font-medium text-text-muted">Project whose code the session may read</label>
        <template v-if="project">
          <AppSelect
            :id="`${id}-project`"
            :model-value="project.id"
            :options="projectOptions"
            :described-by="`${id}-folder`"
            data-testid="principle-project"
            @update:model-value="chosenProjectId = asProjectId($event)"
          />
          <p :id="`${id}-folder`" class="mt-1.5 flex flex-wrap gap-x-2 text-caption text-text-subtle">
            <span class="break-all font-mono">{{ project.repoFolder }}</span>
            <span v-if="occupying" data-testid="principle-project-taken">
              {{ SESSION_PROVIDER_LABEL[occupying.provider] }} is open here: {{ sessionTitle(occupying) }}.
            </span>
          </p>
        </template>
        <template v-else>
          <AppSelect
            :id="`${id}-project`"
            model-value="none"
            :options="[{ value: 'none', label: 'No project has a folder' }]"
            :described-by="`${id}-refusal`"
            disabled
          />
          <p :id="`${id}-refusal`" class="mt-1.5 text-caption text-danger" role="alert" data-testid="principle-no-folder">
            A session reads real code, so it needs a project with a folder on this machine.
          </p>
          <p class="mt-1.5 text-small">
            <RouterLink :to="settingsPath" class="focus-ring rounded-key text-text underline underline-offset-2">Set a folder in a project’s Settings</RouterLink>, or
            <button type="button" class="focus-ring cursor-pointer rounded-key text-text underline underline-offset-2" data-testid="principle-by-hand" @click="emit('write')">write the principle by hand</button>.
          </p>
        </template>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <label :for="`${id}-place`" class="mb-1.5 flex items-center text-small font-medium text-text-muted">
            Place
            <span class="ml-auto text-caption font-normal text-text-subtle">Optional</span>
          </label>
          <AppSelect
            :id="`${id}-place`"
            :model-value="place"
            :options="places"
            :placeholder="LET_SESSION_SUGGEST"
            :described-by="`${id}-place-hint`"
            data-testid="principle-place"
            @update:model-value="choosePlace"
          />
        </div>
        <div>
          <label :for="`${id}-topic`" class="mb-1.5 flex items-center text-small font-medium text-text-muted">
            Topic
            <span class="ml-auto text-caption font-normal text-text-subtle">Optional</span>
          </label>
          <AppSelect
            :id="`${id}-topic`"
            :model-value="topicId"
            :options="topicOptions"
            :placeholder="LET_SESSION_SUGGEST"
            data-testid="principle-topic"
            @update:model-value="topicId = $event ? asPrincipleTopicId($event) : null"
          />
        </div>
      </div>
      <p :id="`${id}-place-hint`" class="mt-1.5 text-caption text-text-subtle">
        {{
          fromSquare
            ? 'Taken from the square you chose. The session says so if another place fits better.'
            : 'General, a language, a framework, or one project’s own.'
        }}
      </p>
    </form>

    <template #footer>
      <div class="flex items-center gap-3">
        <p class="flex min-w-0 flex-1 items-center gap-1.5 text-small text-text-subtle">
          <SessionProviderMark :provider="provider" :size="13" />
          <span>{{ SESSION_PROVIDER_LABEL[provider] }}. Nothing is saved until you agree.</span>
        </p>
        <AppButton type="submit" :form="`${id}-form`" :variant="primary ? 'primary' : 'secondary'" size="sm" :disabled="!ready" :loading="launching" data-testid="principle-start-key">
          Start discussion
        </AppButton>
      </div>
    </template>
  </DiscussionFrame>
</template>
