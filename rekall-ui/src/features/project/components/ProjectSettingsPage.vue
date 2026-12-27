<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import FormPanel from '@/components/ui/FormPanel.vue'
import KnowledgeSettings from '@/features/knowledge/components/KnowledgeSettings.vue'
import ProjectClaimsPane from '@/features/project/components/ProjectClaimsPane.vue'
import ProjectGeneralPane from '@/features/project/components/ProjectGeneralPane.vue'
import ProjectRepositoryGroup from '@/features/project/components/ProjectRepositoryGroup.vue'
import ProjectSettingsRail from '@/features/project/components/ProjectSettingsRail.vue'
import ProjectTaskManagerPane from '@/features/project/components/ProjectTaskManagerPane.vue'
import type { Project } from '@/features/catalog/model/catalog'
import { settingsPaneOf, type SettingsPane } from '@/features/project/model/project-settings'
import { canDictateOrSpeak } from '@/features/voice/api/voice.api'
import ProjectVoiceSettings from '@/features/voice/components/ProjectVoiceSettings.vue'

/** Everything that can be changed on the project: a rail of settings beside the one open. */
const props = defineProps<{ project: Project; segment?: string }>()

const emit = defineEmits<{ deleted: [] }>()

const router = useRouter()
const voiceAvailable = canDictateOrSpeak()
const pane = computed(() => settingsPaneOf(props.segment, voiceAvailable))

function openPane(chosen: SettingsPane): void {
  void router.replace(`/projects/${props.project.id}/settings/${chosen}`)
}
</script>

<template>
  <div
    class="grid h-full min-h-0 grid-cols-1 gap-4 md:grid-cols-[232px_minmax(0,1fr)]"
    aria-label="Project settings"
    data-testid="project-settings"
  >
    <ProjectSettingsRail :selected="pane" @select="openPane" />

    <section class="min-h-0 overflow-y-auto">
      <Transition name="fade-quick" mode="out-in">
        <div :key="pane">
          <ProjectGeneralPane v-if="pane === 'general'" :project="project" @deleted="emit('deleted')" />
          <ProjectVoiceSettings v-else-if="pane === 'talk'" :key="project.id" :project-id="project.id" :project-name="project.title" />
          <div v-else class="form-grid">
            <FormPanel v-if="pane === 'repository'"><ProjectRepositoryGroup :project="project" /></FormPanel>
            <FormPanel v-else-if="pane === 'taskManager'"><ProjectTaskManagerPane :project="project" /></FormPanel>
            <FormPanel v-else-if="pane === 'claims'" class="col-span-full"><ProjectClaimsPane :project="project" /></FormPanel>
            <FormPanel v-else class="col-span-full"><KnowledgeSettings :project="project" /></FormPanel>
          </div>
        </div>
      </Transition>
    </section>
  </div>
</template>
