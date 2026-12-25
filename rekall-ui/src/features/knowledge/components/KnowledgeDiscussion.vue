<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import DiscussionPanel from '@/features/chat/components/DiscussionPanel.vue'
import type { DiscussionSubject } from '@/features/knowledge/lib/page-discussion'
import type { Terminal } from '@/features/claude/model/terminal'

const props = defineProps<{
  session: Terminal
  subject: DiscussionSubject | null
  reviewPath: string | null
  backLabel: string
}>()

const emit = defineEmits<{ hide: [] }>()

const submitted = computed(() => props.reviewPath !== null)
const outcome = computed(() =>
  props.session.discussion?.kind === 'change'
    ? 'The existing proposal now has the revised wording.'
    : 'Your saved page will update when you accept the rewrite.'
)
</script>

<template>
  <DiscussionPanel
    :session="session"
    title="Page discussion"
    :back-label="backLabel"
    submit-label="Submit revision for review"
    submit-request="Submit the revision for review."
    :submit-primary="!submitted"
    data-testid="knowledge-discussion"
    @hide="emit('hide')"
  >
    <template #subject>
      <p
        v-if="subject"
        class="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 text-small text-text-muted"
        data-testid="discussion-subject"
      >
        <strong class="font-semibold text-text">{{ subject.title }}</strong>
        <span class="text-text-subtle"
          >{{ subject.kind }}<template v-if="subject.area"> · {{ subject.area }}</template></span
        >
      </p>
    </template>

    <template #outcome>
      <div
        v-if="submitted"
        class="mb-2.5 rounded-card border border-safe/40 bg-safe-soft px-3.5 py-2.5"
        role="status"
        data-testid="discussion-submitted"
      >
        <p class="flex items-center gap-2 text-small font-semibold text-safe">
          <svg
            class="size-3.5"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m3 8 3 3 7-7" />
          </svg>
          Revision waiting for review
        </p>
        <p class="mt-0.5 text-small text-text-muted">{{ outcome }}</p>
        <RouterLink v-slot="{ href, navigate }" :to="reviewPath ?? ''" custom>
          <a
            :href="href"
            class="key-gold focus-ring mt-2 inline-flex h-8 items-center rounded-control px-3.5 text-body font-semibold"
            data-testid="discussion-review"
            @click="navigate"
          >
            Review change
          </a>
        </RouterLink>
      </div>
    </template>

    <template #note>
      <p class="min-w-0 flex-1 text-small text-text-subtle @max-[72rem]/beside:invisible">
        {{ submitted ? 'Review the revision in Knowledge → Changes.' : 'Agree the wording first, then submit it for review.' }}
      </p>
    </template>
  </DiscussionPanel>
</template>
