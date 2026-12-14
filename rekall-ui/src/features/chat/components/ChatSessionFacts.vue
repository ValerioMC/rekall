<script setup lang="ts">
import ChatFact from './ChatFact.vue'
import TerminalConnectionChips from '@/features/connection/components/TerminalConnectionChips.vue'
import { contextPercent, contextTokens, describeContext } from '@/features/chat/lib/context-readout'
import { formatCost } from '@/features/chat/lib/format-cost'
import type { TurnContext } from '@/features/chat/model/chat-event'
import type { Terminal } from '@/features/claude/model/terminal'

defineProps<{
  session: Terminal
  context: TurnContext | null
  cost: number
}>()
</script>

<template>
  <div
    class="@min-[1060px]/project-chat:order-last @min-[1060px]/project-chat:block @min-[1060px]/project-chat:w-[272px] @min-[1060px]/project-chat:overflow-y-auto @min-[1060px]/project-chat:border-b-0 @min-[1060px]/project-chat:border-l @min-[1060px]/project-chat:bg-transparent @min-[1060px]/project-chat:py-3 @min-[1060px]/project-chat:text-small"
    data-testid="chat-facts"
  >
    <dl class="contents @min-[1060px]/project-chat:block">
      <ChatFact v-if="session.model || session.effort" label="Model">
        <span v-if="session.model" class="min-w-0 font-mono text-text [overflow-wrap:anywhere]">{{ session.model }}</span>
        <span v-if="session.effort">{{ session.effort }} effort</span>
      </ChatFact>
      <ChatFact label="Permissions">
        <span
          class="inline-flex items-center gap-1 font-medium"
          :class="session.skipPermissions ? 'text-warn' : 'text-safe'"
          data-testid="chat-permissions"
        >
          <svg class="size-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M8 1.5 13.5 3.5V8c0 3-2.5 5.2-5.5 6.5C5 13.2 2.5 11 2.5 8V3.5Z" />
            <path v-if="session.skipPermissions" d="M8 5v3m0 2.5v.1" />
            <path v-else d="m5.5 8 1.7 1.7 3.3-3.5" />
          </svg>
          {{ session.skipPermissions ? 'permissions skipped' : 'permissions on' }}
        </span>
      </ChatFact>
      <ChatFact v-if="session.connections.length" label="Connections" inline-label>
        <TerminalConnectionChips :terminal-id="session.id" :project-id="session.projectId" :connections="session.connections" />
      </ChatFact>
    </dl>
    <dl
      v-if="context || cost > 0"
      class="ml-auto flex items-center gap-x-4 @min-[1060px]/project-chat:block @min-[1060px]/project-chat:border-t @min-[1060px]/project-chat:border-border"
    >
      <ChatFact v-if="context" label="Context">
        <span
          class="font-mono tabular-nums @min-[1060px]/project-chat:text-text"
          :title="describeContext(context)"
          data-testid="chat-readout-context"
        >
          <span class="@min-[1060px]/project-chat:hidden">context </span>{{ contextPercent(context) }}%
        </span>
        <small class="hidden basis-full text-caption text-text-subtle @min-[1060px]/project-chat:block" data-testid="chat-context-tokens">
          {{ contextTokens(context) }}
        </small>
      </ChatFact>
      <ChatFact v-if="cost > 0" label="Cost">
        <span class="font-mono tabular-nums @min-[1060px]/project-chat:text-text" data-testid="chat-readout-cost">
          {{ formatCost(cost) }}
        </span>
        <small class="hidden basis-full text-caption text-text-subtle @min-[1060px]/project-chat:block">this session so far</small>
      </ChatFact>
    </dl>
  </div>
</template>
