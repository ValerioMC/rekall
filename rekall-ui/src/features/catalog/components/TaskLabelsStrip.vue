<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import SkillField from '@/features/skills/components/SkillField.vue'
import TaskTagControl from '@/features/tags/components/TaskTagControl.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConsoleStore } from '@/stores/console.store'
import { skillsOfTag, type SkillAssignment } from '@/features/skills/model/skill-assignment'
import type { Task } from '@/features/catalog/model/catalog'

const props = defineProps<{ task: Task }>()

const store = useConsoleStore()
const { taskSkills: owned, tagSkills: tagged } = storeToRefs(store)
const { run } = useAsyncAction()

const own = computed(() =>
  owned.value
    .filter((skill) => skill.taskId === props.task.id && skill.stepId === null)
    .map((skill): SkillAssignment => ({ name: skill.skillName, arguments: skill.arguments }))
)
const fromTag = computed(() => skillsOfTag(props.task.tagId, tagged.value))

function save(skills: readonly SkillAssignment[]): void {
  void run(() => store.assignTaskSkills(props.task.id, skills))
}
</script>

<template>
  <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5" data-testid="task-labels">
    <TaskTagControl :task="task" />
    <SkillField :model-value="own" :inherited="fromTag" owner="task" @update:model-value="save" />
  </div>
</template>
