<script setup lang="ts">
import StepAudienceSwitch from '@/features/steps/components/StepAudienceSwitch.vue'
import StepDetailEditor from '@/features/steps/components/StepDetailEditor.vue'
import StepPassHistory from '@/features/steps/components/StepPassHistory.vue'
import { useStepEditor } from '@/features/steps/composables/useStepEditor'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { Task } from '@/features/catalog/model/catalog'

/**
 * What a step says, as one of its two texts: For you, the guide the developer reviews it by, which a
 * send-back leaves in place; For session, the passes it was sent back from and then the brief being
 * written, named as the feedback for the next pass once it was sent back.
 */
defineProps<{ step: TaskStep; task: Task }>()

const editor = useStepEditor()
</script>

<template>
  <div class="flex flex-col gap-5" data-testid="step-detail">
    <StepAudienceSwitch />

    <StepDetailEditor
      v-if="editor.audience.value === 'developer'"
      key="guide"
      bare
      lead-ins
      :step-title="step.title"
      testid-prefix="step-guide"
      editor-height="24rem"
      placeholder="What this step delivers and why, for you to review it by. Markdown; the working session never gets it."
      empty-text="No guide written for this step."
      write-prompt="Write the guide"
      :path-root="task.projectRepoFolder"
      :task-id="task.id"
    />

    <template v-else>
      <StepPassHistory v-if="step.passes.length" :passes="step.passes" />

      <StepDetailEditor
        key="brief"
        bare
        :step-title="step.title"
        testid-prefix="step"
        :label="step.passes.length ? `Feedback for pass ${step.passes.length + 1}` : undefined"
        editor-height="24rem"
        :placeholder="
          step.passes.length
            ? 'What the next pass has to change. Claude reads it after the sealed passes above.'
            : 'What this step has to do. Markdown, and Claude gets it while the step is open.'
        "
        :empty-text="step.passes.length ? 'No feedback yet.' : 'Nothing written under this step yet.'"
        :write-prompt="step.passes.length ? 'Write what the next pass has to change' : 'Write the detail'"
        :path-root="task.projectRepoFolder"
        :task-id="task.id"
      />
    </template>
  </div>
</template>
