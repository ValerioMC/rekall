<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import SourceUseRow from './SourceUseRow.vue'
import { generalOf, withoutGeneral } from '@/features/principles/lib/principle-library'
import type { SourceUse } from '@/features/principles/lib/project-choice'
import type { PrincipleLanguage, PrincipleSet } from '@/features/principles/model/principles'
import type { PrincipleSetId } from '@/model/branded'

export interface SourceState {
  readonly use: SourceUse
  readonly ticked: number
  readonly leftOut: number
}

const props = defineProps<{
  projectTitle: string
  languages: readonly PrincipleLanguage[]
  stateOf: (set: PrincipleSet) => SourceState
  ownCount: number
  busy: boolean
}>()

const emit = defineEmits<{ use: [setId: PrincipleSetId, use: SourceUse]; open: [setId: PrincipleSetId] }>()

const general = computed(() => generalOf(props.languages))
const specific = computed(() => withoutGeneral(props.languages))
</script>

<template>
  <aside class="overflow-hidden rounded-card border border-border bg-surface" :aria-label="`What ${projectTitle} follows`" data-testid="built-with">
    <SourceUseRow
      v-if="general"
      :set="general"
      :state="stateOf(general)"
      :busy="busy"
      @use="emit('use', general.id, $event)"
      @open="emit('open', general.id)"
    />
    <header class="px-3.5 py-3" :class="general && 'border-t border-border-strong'">
      <h3 class="text-title font-semibold text-text">Built with</h3>
      <p class="mt-0.5 text-caption text-text-subtle">
        Take a language or framework not at all, only the principles you tick, or whole.
        <RouterLink :to="{ name: 'principles' }" class="focus-ring rounded-key text-text underline underline-offset-2">Open library</RouterLink>
      </p>
    </header>

    <template v-for="entry in specific" :key="entry.language.id">
      <SourceUseRow
        :set="entry.language"
        :state="stateOf(entry.language)"
        :busy="busy"
        @use="emit('use', entry.language.id, $event)"
        @open="emit('open', entry.language.id)"
      />
      <SourceUseRow
        v-for="(framework, index) in entry.frameworks"
        :key="framework.id"
        :set="framework"
        :state="stateOf(framework)"
        :busy="busy"
        nested
        :last="index === entry.frameworks.length - 1"
        @use="emit('use', framework.id, $event)"
        @open="emit('open', framework.id)"
      />
    </template>
    <p v-if="specific.length === 0" class="border-t border-border px-3.5 py-3 text-caption text-text-muted">
      The library holds no language yet.
    </p>

    <div class="border-t border-border px-3.5 pb-3 pt-2.5">
      <div class="flex items-baseline justify-between gap-2">
        <strong class="font-semibold text-text">{{ projectTitle }}’s own</strong>
        <small class="whitespace-nowrap text-caption tabular-nums text-text-subtle">{{ ownCount }} {{ ownCount === 1 ? 'principle' : 'principles' }}</small>
      </div>
      <p class="mt-1.5 text-caption text-text-muted">
        {{ ownCount > 0 ? `Only ${projectTitle} follows them. They always apply.` : 'None yet. Rules only this project follows.' }}
      </p>
    </div>
  </aside>
</template>
