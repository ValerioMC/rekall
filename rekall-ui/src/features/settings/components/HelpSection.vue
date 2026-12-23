<script setup lang="ts">
import { computed, ref } from 'vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import AppInput from '@/components/ui/AppInput.vue'
import HelpContextPanel from '@/features/settings/components/HelpContextPanel.vue'
import { findInHelp, HELP_DEFAULTS, type HelpValues } from '@/features/settings/lib/help-template'
import { helpContextOf } from '@/features/settings/model/help-context'

/** What a session can do in Rekall: the context the rail names, or what the search finds across all of them. */
const props = defineProps<{ contextId: string | undefined }>()

const project = ref('')
const task = ref('')
const query = ref('')

const values = computed<HelpValues>(() => ({ project: project.value, task: task.value }))
const context = computed(() => helpContextOf(props.contextId))
const readingReferences = computed(() => context.value.id === 'markdown-references' || context.value.id === 'principles')
const matches = computed(() => (query.value.trim() ? findInHelp(query.value) : null))
const showCommandFields = computed(() =>
  !readingReferences.value || matches.value?.some((match) => match.commands.length > 0 || match.examples.length > 0)
)
const contentKey = computed(() => {
  if (!matches.value) return `topic:${context.value.id}`
  return matches.value.length ? 'search:results' : 'search:empty'
})
</script>

<template>
  <section class="flex flex-col gap-6" aria-label="Help" data-testid="help-section">
    <p v-if="!readingReferences" class="text-small text-text-muted">What a session can do in Rekall. What you type in Project and Task goes into every command and request, copied ready to paste.</p>

    <div class="grid gap-3" :class="showCommandFields ? 'min-[640px]:grid-cols-[1fr_1fr_1.6fr]' : 'max-w-sm'">
      <label v-if="showCommandFields" class="flex flex-col gap-1.5 text-small font-medium text-text-muted">
        Project label
        <AppInput v-model="project" :placeholder="HELP_DEFAULTS.project" mono />
      </label>
      <label v-if="showCommandFields" class="flex flex-col gap-1.5 text-small font-medium text-text-muted">
        Task code
        <AppInput v-model="task" :placeholder="HELP_DEFAULTS.task" mono />
      </label>
      <label class="flex flex-col gap-1.5 text-small font-medium text-text-muted">
        Find in Help
        <AppInput v-model="query" type="search" :placeholder="readingReferences ? 'page, connection, task' : 'create task, rekall_note, wrapup'" />
      </label>
    </div>

    <Transition name="route-pane" @leave="(_element, done) => done()">
      <div :key="contentKey" class="flex flex-col gap-6">
        <template v-if="matches">
          <AppEmptyState
            v-if="!matches.length"
            title="Nothing matches"
            description="Try a keyword, a tool name or part of a command or reference."
          />
          <HelpContextPanel v-for="found in matches" :key="found.id" :context="found" :values="values" :show-summary="false" />
        </template>
        <HelpContextPanel v-else :context="context" :values="values" :show-summary="true" />
      </div>
    </Transition>
  </section>
</template>
