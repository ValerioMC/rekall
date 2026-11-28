<script setup lang="ts">
import TreeNode from '@/components/ui/TreeNode.vue'
import { HELP_CONTEXTS, HELP_GROUPS, type HelpContextId } from '@/features/settings/model/help-context'

defineProps<{ topic: HelpContextId }>()
</script>

<template>
  <div data-testid="settings-help-topics">
    <div v-for="group in HELP_GROUPS" :key="group.id">
      <h3 class="pb-0.5 pl-8 pt-2 text-caption font-medium text-text-subtle">{{ group.label }}</h3>
      <TreeNode
        v-for="context in HELP_CONTEXTS.filter((candidate) => candidate.group === group.id)"
        :key="context.id"
        depth="sub"
        :to="`/settings/help/${context.id}`"
        :selected="topic === context.id"
        :data-testid="`settings-help-topic-${context.id}`"
      >
        {{ context.label }}
      </TreeNode>
    </div>
  </div>
</template>
