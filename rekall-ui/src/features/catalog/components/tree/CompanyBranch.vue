<script setup lang="ts">
import { useRoute } from 'vue-router'
import CompanyMark from '@/components/ui/CompanyMark.vue'
import TreeBranch from '@/components/ui/TreeBranch.vue'
import TreeNode from '@/components/ui/TreeNode.vue'
import type { CompanyBranch } from '@/features/catalog/lib/catalog-tree'

/** A company of the tree over its projects, each with what waits for review and whether a session works on it. */
defineProps<{ branch: CompanyBranch; open: boolean; selected: boolean }>()

defineEmits<{ toggle: [] }>()

const route = useRoute()
</script>

<template>
  <TreeBranch
    class="mt-0.5"
    :to="{ name: 'companies', params: { id: branch.company.id } }"
    :selected="selected"
    :open="open"
    :name="branch.company.name"
    data-testid="company-node"
    @toggle="$emit('toggle')"
  >
    <template #label>
      <CompanyMark :company-id="branch.company.id" :name="branch.company.name" :image-version="branch.company.logoImageVersion" :size="20" />
      <span class="min-w-0 flex-1 truncate">{{ branch.company.name }}</span>
      <span
        v-if="branch.reviewing"
        class="text-small font-semibold tabular-nums text-accent-strong"
        :title="`${branch.reviewing} to review`"
        data-testid="company-reviewing"
      >
        {{ branch.reviewing }}
      </span>
      <span v-else class="text-caption tabular-nums text-text-subtle">{{ branch.projectCount }}</span>
    </template>
    <TreeNode
      v-for="one in branch.shown"
      :key="one.project.id"
      depth="leaf"
      :to="{ name: 'project-summary', params: { id: one.project.id } }"
      :selected="route.name === 'project-summary' && route.params.id === one.project.id"
      data-testid="project-node"
    >
      <span class="min-w-0 flex-1 truncate">{{ one.project.title }}</span>
      <span v-if="one.sessionAtWork" class="size-2 shrink-0 rounded-full bg-session" title="A session is working" data-testid="project-session">
        <span class="sr-only">A session is working</span>
      </span>
      <span v-if="one.reviewing" class="text-small font-semibold tabular-nums text-accent-strong" :title="`${one.reviewing} to review`">
        {{ one.reviewing }}
      </span>
    </TreeNode>
  </TreeBranch>
</template>
