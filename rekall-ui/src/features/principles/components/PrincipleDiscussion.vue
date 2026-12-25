<script setup lang="ts">
import { computed } from 'vue'
import PrincipleOutcomeCard from './PrincipleOutcomeCard.vue'
import ProjectInitial from './ProjectInitial.vue'
import DiscussionPanel from '@/features/chat/components/DiscussionPanel.vue'
import { ideaOf } from '@/features/principles/lib/principle-discussion'
import type { Terminal } from '@/features/claude/model/terminal'
import type { PrincipleOutcome, SavedPrinciple } from '@/features/principles/lib/principle-outcome'
import type { PrincipleSet } from '@/features/principles/model/principles'

const props = defineProps<{
  session: Terminal
  projectTitle: string
  backLabel: string
  outcome: PrincipleOutcome | null
  earlier: readonly SavedPrinciple[]
  following: boolean
  primary: boolean
}>()

const emit = defineEmits<{ hide: []; open: [saved: SavedPrinciple]; follow: [set: PrincipleSet] }>()

const idea = computed(() => ideaOf(props.session.principle))
</script>

<template>
  <DiscussionPanel
    :session="session"
    title="Principle discussion"
    :back-label="backLabel"
    submit-label="Save principle"
    submit-request="Save the agreed principle."
    :submit-primary="primary && outcome === null"
    data-testid="principle-discussion"
    @hide="emit('hide')"
  >
    <template #subject>
      <div class="mt-1.5 text-small" data-testid="discussion-subject">
        <p v-if="idea" class="line-clamp-2 text-text">{{ idea }}</p>
        <ProjectInitial class="mt-1 text-text-subtle" :title="projectTitle" />
      </div>
    </template>

    <template #outcome>
      <PrincipleOutcomeCard
        v-if="outcome"
        :key="`${outcome.saved.id}:${outcome.saved.savedAt}`"
        :outcome="outcome"
        :earlier="earlier"
        :project-id="session.projectId"
        :project-title="projectTitle"
        :following="following"
        :primary="primary"
        @open="emit('open', $event)"
        @follow="emit('follow', $event)"
      />
    </template>

    <template #note>
      <p class="min-w-0 flex-1 text-small text-text-subtle">
        {{ outcome ? 'Go on here to discuss another.' : 'Agree the wording first, then save it.' }}
      </p>
    </template>
  </DiscussionPanel>
</template>
