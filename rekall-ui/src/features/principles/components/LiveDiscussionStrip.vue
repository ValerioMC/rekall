<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { ideaOf } from '@/features/principles/lib/principle-discussion'
import type { Terminal } from '@/features/claude/model/terminal'

const props = defineProps<{ session: Terminal; projectTitle: string; primary: boolean }>()

const emit = defineEmits<{ show: [] }>()

const idea = computed(() => ideaOf(props.session.principle) || 'A new principle')
const state = computed(() => {
  const provider = SESSION_PROVIDER_LABEL[props.session.provider]
  if (props.session.chatState === 'working') return `${provider} is working on ${props.projectTitle}.`
  if (props.session.chatState === null) return `${provider} is open on ${props.projectTitle}.`
  return `${provider} answered on ${props.projectTitle} and waits for you.`
})
</script>

<template>
  <div class="strip mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-session-line bg-surface py-2 pl-3.5 pr-2.5" role="status" data-testid="principle-discussion-strip">
    <span class="session-orb size-2 shrink-0 rounded-full bg-session" aria-hidden="true" />
    <p class="min-w-0 flex-[1_1_260px]">
      <span class="block truncate font-medium text-text">{{ idea }}</span>
      <span class="text-small">{{ state }}</span>
    </p>
    <AppButton :variant="primary ? 'primary' : 'secondary'" size="sm" data-testid="principle-discussion-show" @click="emit('show')">
      Show discussion
    </AppButton>
  </div>
</template>

<style scoped>
:root:not([data-motion='reduced']) .strip {
  animation: arrive var(--motion-move) var(--ease-enter) both;
}

@keyframes arrive {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
}
</style>
