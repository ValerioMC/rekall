<script setup lang="ts">
import { computed } from 'vue'
import TreeNode from '@/components/ui/TreeNode.vue'
import SettingsHelpTopics from '@/features/settings/components/SettingsHelpTopics.vue'
import type { HelpContextId } from '@/features/settings/model/help-context'
import { SETTINGS_SECTION_LABEL, matchingSettingsGroups, type SettingsSection } from '@/features/settings/model/settings-section'

/** The sections of Settings in their groups, narrowed by the search, with the Help topics under Help while it is open. */
const props = defineProps<{ needle: string; section: SettingsSection; topic: HelpContextId; voiceAvailable: boolean }>()
defineEmits<{ clear: [] }>()

const groups = computed(() => matchingSettingsGroups(props.needle, props.voiceAvailable))
</script>

<template>
  <div data-testid="settings-tree">
    <div v-for="group in groups" :key="group.label" data-testid="settings-group">
      <h2 class="px-2.5 pb-1 pt-3.5 text-caption font-medium text-text-subtle">{{ group.label }}</h2>
      <template v-for="id in group.sections" :key="id">
        <TreeNode :to="`/settings/${id}`" :selected="section === id" :data-testid="`settings-node-${id}`">
          {{ SETTINGS_SECTION_LABEL[id] }}
        </TreeNode>
        <Transition name="disclosure" @leave="(_element, done) => done()">
          <SettingsHelpTopics v-if="id === 'help' && section === 'help'" :topic="topic" />
        </Transition>
      </template>
    </div>
    <div v-if="!groups.length" class="flex flex-col items-center gap-2 px-2.5 py-9 text-center text-text-subtle" data-testid="settings-no-match">
      <p>No setting matches “{{ needle }}”.</p>
      <button type="button" class="rounded-control px-2 py-1 text-small text-text-muted underline underline-offset-2 hover:text-text" data-testid="settings-clear-search" @click="$emit('clear')">Show every section</button>
    </div>
  </div>
</template>
