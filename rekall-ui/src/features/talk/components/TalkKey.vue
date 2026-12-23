<script setup lang="ts">
import { computed } from 'vue'
import type { Task } from '@/features/catalog/model/catalog'
import SubjectTalkKey from '@/features/talk/components/SubjectTalkKey.vue'
import type { TalkSubject } from '@/features/talk/model/talk'

/** The key of a task's talk. The reason it is off is also a line under the task's actions. */
const props = defineProps<{ task: Task }>()

const subject = computed<TalkSubject>(() => ({ kind: 'task', taskId: props.task.id }))
</script>

<template>
  <SubjectTalkKey :subject="subject" label="Talk" name="Talk about this task" hint="Talk about this task while you move around" />
</template>
