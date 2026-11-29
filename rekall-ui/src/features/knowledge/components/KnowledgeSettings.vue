<script setup lang="ts">
import { ref, useId } from 'vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConsoleStore } from '@/stores/console.store'
import type { Project } from '@/features/catalog/model/catalog'

/** What sessions propose to the project's knowledge base, saved as it is switched. */
const props = defineProps<{ project: Project }>()

const PROPOSALS = 'Propose knowledge when a session finishes'

const store = useConsoleStore()
const { run, isRunning } = useAsyncAction()
const description = useId()
const wanted = ref<boolean | null>(null)

async function setProposals(enabled: boolean): Promise<void> {
  if (isRunning.value) return
  wanted.value = enabled
  await run(() => store.saveProjectKnowledgeProposals(props.project.id, enabled), 'Saved')
  wanted.value = null
}
</script>

<template>
  <section class="flex items-start gap-3.5" aria-label="Knowledge" data-testid="settings-knowledge">
    <AppSwitch
      class="mt-0.5"
      :model-value="wanted ?? project.knowledgeProposals"
      :label="PROPOSALS"
      :described-by="description"
      data-testid="knowledge-proposals-switch"
      @update:model-value="setProposals"
    />
    <div class="min-w-0 flex-1">
      <h3 class="text-body font-semibold text-text">{{ PROPOSALS }}</h3>
      <p :id="description" class="mt-1 max-w-[70ch] text-small leading-relaxed text-text-muted">
        Before it writes the wrapup, a session reads what the knowledge base already says and proposes what the task
        adds. You accept or reject each change.
      </p>
    </div>
  </section>
</template>
