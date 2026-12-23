<script setup lang="ts">
import { computed } from 'vue'
import type { TalkHeading } from '@/features/talk/composables/useTalkHeading'

/** What a talk is for, until the first message is sent. */
const props = defineProps<{ heading: TalkHeading }>()

const taskExample = computed(() => `${props.heading.project?.taskKey ?? 'RK'}-12`)
</script>

<template>
  <div v-if="heading.kind === 'task'" data-testid="talk-intro">
    <p class="text-text">Walk around Rekall and say what you want to change.</p>
    <p class="mt-1.5 text-small text-text-muted">Your words are filed under the screen you are on. Press Point to pick one thing on it.</p>
  </div>
  <div v-else data-testid="talk-intro">
    <p class="text-text">Walk around the pages and say what you want to change.</p>
    <p class="mt-1.5 text-small text-text-muted">
      Your words are filed under the page you are on. Name a task, such as {{ taskExample }}, and the session reads it whole before it answers.
    </p>
  </div>
</template>
