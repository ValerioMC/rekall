<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { setsOf } from '@/features/principles/lib/principle-library'
import type { PrincipleLanguage, PrincipleTopic } from '@/features/principles/model/principles'
import { asPrincipleSetId, asPrincipleTopicId, type PrincipleSetId, type PrincipleTopicId, type ProjectId } from '@/model/branded'

const props = defineProps<{
  languages: readonly PrincipleLanguage[]
  topics: readonly PrincipleTopic[]
  topicId: PrincipleTopicId
  title: string
  projectId: ProjectId
  projectTitle: string
  error: string | null
  sending: boolean
}>()

const emit = defineEmits<{ cancel: []; confirm: [setId: PrincipleSetId, topicId: PrincipleTopicId]; retarget: [] }>()

const name = useId()
const sets = computed(() => props.languages.flatMap(setsOf))
const target = ref<string>(props.languages[0]?.language.id ?? '')
const topic = ref<string>(props.topicId)
const topicOptions = computed(() => props.topics.map((entry) => ({ value: entry.id, label: entry.name })))
const chosen = computed(() => sets.value.find((set) => set.id === target.value) ?? null)
const gaining = computed(() =>
  (chosen.value?.usedBy ?? []).filter((use) => use.adoptsSet && use.projectId !== props.projectId)
)

function retarget(id: string): void {
  target.value = id
  emit('retarget')
}

function confirm(): void {
  if (!chosen.value) return
  emit('confirm', asPrincipleSetId(chosen.value.id), asPrincipleTopicId(topic.value))
}
</script>

<template>
  <AppDialog label="Move into the library" panel-class="max-w-[520px]" return-focus @dismiss="emit('cancel')">
    <div class="space-y-4 p-5" data-testid="promote-dialog">
      <div>
        <h2 class="text-title font-semibold text-text">Move into the library</h2>
        <p class="mt-1 text-text-muted">{{ title }}</p>
      </div>

      <fieldset>
        <legend class="mb-1.5 text-caption font-semibold text-text-subtle">Language or framework</legend>
        <ul class="max-h-52 overflow-y-auto rounded-control border border-border">
          <li v-for="set in sets" :key="set.id" class="border-t border-border first:border-t-0">
            <label class="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 hover:bg-surface-raised" :class="set.parentId && 'pl-8'">
              <input
                type="radio"
                class="accent-text"
                :name="name"
                :checked="set.id === target"
                :data-testid="`promote-to-${set.id}`"
                @change="retarget(set.id)"
              />
              {{ set.name }}
            </label>
          </li>
        </ul>
        <p v-if="error" class="mt-1.5 text-caption text-danger" role="alert">{{ error }}</p>
      </fieldset>

      <label class="block text-caption font-semibold text-text-subtle">
        Topic
        <AppSelect v-model="topic" class="mt-1.5 font-normal" :options="topicOptions" aria-label="Topic" data-testid="promote-topic" />
      </label>

      <div>
        <span class="mb-1.5 block text-caption font-semibold text-text-subtle">Who receives it</span>
        <ul class="overflow-hidden rounded-control border border-border text-small" data-testid="promote-receivers">
          <li v-for="use in gaining" :key="use.projectId" class="flex items-center gap-2.5 px-3 py-2">
            <span class="text-text">{{ use.projectTitle }}</span>
            <span class="text-text-subtle">takes {{ chosen?.name }} whole</span>
            <span class="ml-auto whitespace-nowrap font-semibold text-text">starts receiving it</span>
          </li>
          <li v-if="gaining.length === 0" class="px-3 py-2 text-text-subtle">No other project takes {{ chosen?.name }} whole.</li>
          <li class="flex items-center gap-2.5 border-t border-border px-3 py-2">
            <span class="text-text">{{ projectTitle }}</span>
            <span class="text-text-subtle">it was its own</span>
            <span class="ml-auto whitespace-nowrap font-semibold text-text">keeps it</span>
          </li>
        </ul>
      </div>
    </div>

    <div class="flex justify-end gap-2 border-t border-border bg-canvas px-5 py-3">
      <AppButton size="sm" variant="ghost" @click="emit('cancel')">Cancel</AppButton>
      <AppButton size="sm" variant="primary" :disabled="!chosen" :loading="sending" data-testid="promote-confirm" @click="confirm">
        Move into the library
      </AppButton>
    </div>
  </AppDialog>
</template>
