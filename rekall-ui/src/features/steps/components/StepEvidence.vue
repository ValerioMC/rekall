<script setup lang="ts">
import { computed } from 'vue'
import StepCheckResults from '@/features/check/components/StepCheckResults.vue'
import ProviderTokenUsage from '@/features/tokens/components/ProviderTokenUsage.vue'
import { useTokenUsageStore } from '@/features/tokens/store/tokenUsage.store'
import CommitReferenceList from '@/features/commits/components/CommitReferenceList.vue'
import { useConsoleStore } from '@/stores/console.store'
import type { TaskStep } from '@/features/steps/model/task-step'

/** What was found on a step: the last run of each check and the commits logged against it. Each shows only when there is something. */
const props = defineProps<{ step: TaskStep }>()

const store = useConsoleStore()
const tokens = useTokenUsageStore()
const providers = computed(() => tokens.providersOfStep(props.step.id))
const commits = computed(() => store.stepCommitReferences(props.step.id))
const showsTokens = computed(() => providers.value.length > 0 || ['RUNNING', 'CLAIMED', 'DONE'].includes(props.step.state))
const showsBoth = computed(() => showsTokens.value && commits.value.length > 0)
</script>

<template>
  <div class="min-w-0" data-testid="step-evidence-body">
    <StepCheckResults :step="step" />

    <div v-if="showsTokens || commits.length" class="@container" data-testid="step-evidence-band">
      <div
        class="grid grid-cols-1 rounded-card border border-border bg-surface"
        :class="showsBoth && '@min-[43.75rem]:grid-cols-[max-content_minmax(0,1fr)]'"
      >
        <section v-if="showsTokens" class="min-w-0 px-3 pb-2 pt-2.5 @min-[43.75rem]:px-3.5" aria-label="Step token usage">
          <h4 class="flex h-[22px] items-center text-caption font-medium text-text-muted">Tokens generated</h4>
          <ProviderTokenUsage :providers="providers" aligned />
        </section>

        <section
          v-if="commits.length"
          class="min-w-0 px-3 pb-2 pt-2.5 @min-[43.75rem]:px-3.5"
          :class="showsBoth && 'border-t border-border @min-[43.75rem]:border-l @min-[43.75rem]:border-t-0'"
          data-testid="step-commits"
        >
          <h4 class="flex h-[22px] items-center gap-1.5 text-caption font-medium text-text-muted">
            Commits
            <span class="font-mono font-normal text-text-subtle">{{ commits.length }}</span>
          </h4>
          <CommitReferenceList :references="commits" dense />
        </section>
      </div>
    </div>
  </div>
</template>
