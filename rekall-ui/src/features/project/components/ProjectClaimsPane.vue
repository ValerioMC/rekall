<script setup lang="ts">
import SavedSwitch from '@/components/ui/SavedSwitch.vue'
import ProjectChecksEditor from '@/features/check/components/ProjectChecksEditor.vue'
import { useConsoleStore } from '@/stores/console.store'
import type { Project } from '@/features/catalog/model/catalog'

/** What happens when a session claims a step: the checks it has to pass, then who approves it. */
defineProps<{ project: Project }>()

const store = useConsoleStore()
</script>

<template>
  <div class="flex flex-col gap-6" data-testid="settings-claims">
    <ProjectChecksEditor :project="project" />
    <SavedSwitch
      :model-value="project.autoApproveSteps"
      label="Approve a step when it is claimed"
      :save="(enabled) => store.saveProjectAutoApproveSteps(project.id, enabled)"
      data-testid="auto-approve-steps-switch"
    >
      A step a session claims is ticked done at once, with no review in the console. The claim still runs the checks
      and commits as before.
    </SavedSwitch>
  </div>
</template>
