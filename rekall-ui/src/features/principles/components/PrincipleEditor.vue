<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import PlacePicker from './PlacePicker.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import type { PlaceGroup } from '@/features/principles/lib/places'
import type { PrincipleDraft } from '@/features/principles/lib/principle-changes'
import { formatCount } from '@/features/principles/lib/principle-copy'
import { PRINCIPLE_BODY_MAX, PRINCIPLE_TITLE_MAX, type PrincipleTopic } from '@/features/principles/model/principles'
import type { PrincipleTopicId } from '@/model/branded'

const props = withDefaults(
  defineProps<{
    creating: boolean
    initial: PrincipleDraft
    places: readonly PlaceGroup[]
    topics: readonly PrincipleTopic[]
    titleError?: string | null
    saving?: boolean
    heading?: string | null
    hint?: string | null
    footnote?: string | null
    /** Offers to move the principle, with what is written now, into the library. */
    promotable?: boolean
  }>(),
  { titleError: null, saving: false, heading: null, hint: null, footnote: null, promotable: false }
)

const emit = defineEmits<{ save: [draft: PrincipleDraft]; promote: [draft: PrincipleDraft]; cancel: []; dirty: [dirty: boolean]; place: [setId: string | null]; retitle: [] }>()

const titleId = useId()
const title = ref(props.initial.title)
const body = ref(props.initial.bodyMarkdown)
const setId = ref<string | null>(props.initial.setId)
const topicId = ref<PrincipleTopicId | null>(props.initial.topicId)

const dirty = computed(() => {
  if (props.creating) return title.value.trim() !== '' || body.value.trim() !== ''
  return (
    title.value !== props.initial.title ||
    body.value !== props.initial.bodyMarkdown ||
    setId.value !== props.initial.setId ||
    topicId.value !== props.initial.topicId
  )
})

const overLimit = computed(() => body.value.length > PRINCIPLE_BODY_MAX)
const placed = computed(() => setId.value !== null && topicId.value !== null)
const canSave = computed(
  () => title.value.trim() !== '' && placed.value && !overLimit.value && (props.creating || dirty.value)
)

watch(dirty, (value) => emit('dirty', value), { immediate: true })
watch(setId, (value) => emit('place', value), { immediate: true })

function retitle(value: string): void {
  title.value = value
  emit('retitle')
}

function choose(nextSetId: string | null, nextTopicId: PrincipleTopicId | null): void {
  setId.value = nextSetId
  topicId.value = nextTopicId
}

function draft(): PrincipleDraft {
  return { title: title.value, bodyMarkdown: body.value, setId: setId.value, topicId: topicId.value }
}

function save(): void {
  if (!canSave.value || props.saving) return
  emit('save', draft())
}

function onKeydown(event: KeyboardEvent): void {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's') return
  event.preventDefault()
  save()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  emit('dirty', false)
})
</script>

<template>
  <div :class="$slots.aside ? 'split' : 'solo'">
    <div class="rounded-card border border-border bg-surface">
      <header class="border-b border-border px-5 py-4">
        <h2 class="text-heading font-medium tracking-[-0.015em] text-text" data-testid="principle-editor-heading">
          {{ heading ?? (creating ? 'New principle' : 'Edit principle') }}
        </h2>
        <p class="mt-1 text-caption text-text-subtle">
          {{ hint ?? 'Pick the square where it belongs. The number says what is already written there.' }}
        </p>
      </header>

      <form class="flex flex-col gap-4 px-5 py-4" @submit.prevent="save">
        <div>
          <label :for="titleId" class="mb-1.5 block text-caption font-semibold text-text-subtle">Title</label>
          <AppInput
            :id="titleId"
            :model-value="title"
            placeholder="State the rule in one line"
            :maxlength="PRINCIPLE_TITLE_MAX"
            :aria-invalid="titleError ? 'true' : undefined"
            data-testid="principle-title-input"
            @update:model-value="retitle"
          />
          <p v-if="titleError" class="mt-1.5 text-caption text-danger" role="alert" data-testid="principle-title-error">
            {{ titleError }} Your text is kept.
          </p>
        </div>

        <div>
          <span class="mb-1.5 block text-caption font-semibold text-text-subtle">
            Where it goes: a language or framework, and a topic
          </span>
          <PlacePicker :groups="places" :topics="topics" :set-id="setId" :topic-id="topicId" @select="choose" />
        </div>

        <div>
          <span class="mb-1.5 block text-caption font-semibold text-text-subtle">Text, in markdown</span>
          <div class="h-[320px]">
            <AppMarkdownEditor :model-value="body" height="320px" placeholder="State the rule, then why, then an example." @update:model-value="body = $event" />
          </div>
          <div class="mt-2 flex items-center gap-2.5 text-caption text-text-subtle">
            <span class="h-1 w-40 overflow-hidden rounded-full bg-surface-raised" aria-hidden="true">
              <span class="block h-full origin-left bg-text-muted" :style="{ transform: `scaleX(${Math.min(body.length / PRINCIPLE_BODY_MAX, 1)})` }" />
            </span>
            <span class="tabular-nums" :class="overLimit && 'text-danger'" data-testid="principle-char-count">
              {{ formatCount(body.length) }} of {{ formatCount(PRINCIPLE_BODY_MAX) }} characters
            </span>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-end gap-2">
          <span v-if="!placed" class="mr-auto text-caption text-text-subtle" data-testid="principle-unplaced">
            Choose where it goes to save it.
          </span>
          <span v-else-if="footnote" class="mr-auto text-caption text-text-subtle">{{ footnote }}</span>
          <AppButton variant="ghost" data-testid="principle-cancel" @click="emit('cancel')">Cancel</AppButton>
          <AppButton v-if="promotable" :disabled="title.trim() === '' || !placed || overLimit" data-testid="principle-promote" @click="emit('promote', draft())">
            Move to the library…
          </AppButton>
          <AppButton type="submit" variant="primary" :disabled="!canSave" :loading="saving" title="Save (⌘S)" data-testid="principle-save">
            Save principle
          </AppButton>
        </div>
      </form>
    </div>

    <aside v-if="$slots.aside">
      <slot name="aside" />
    </aside>
  </div>
</template>

<style scoped>
.solo {
  max-width: 860px;
}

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
