<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import TreeShell from '@/components/shell/TreeShell.vue'
import FindField from '@/components/ui/FindField.vue'
import PaneHeadline from '@/components/ui/PaneHeadline.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import PictureCleanupPanel from '@/features/picture/components/PictureCleanupPanel.vue'
import AppearanceSection from '@/features/settings/components/AppearanceSection.vue'
import AntigravitySection from '@/features/settings/components/AntigravitySection.vue'
import BackupsSection from '@/features/settings/components/BackupsSection.vue'
import CodexSection from '@/features/settings/components/CodexSection.vue'
import SharedSessionSection from '@/features/settings/components/SharedSessionSection.vue'
import ClaudeCodeSection from '@/features/settings/components/ClaudeCodeSection.vue'
import DatabaseSection from '@/features/settings/components/DatabaseSection.vue'
import DeveloperProfileBadge from '@/features/settings/components/DeveloperProfileBadge.vue'
import DeveloperProfileSection from '@/features/settings/components/DeveloperProfileSection.vue'
import GuardProtectionSection from '@/features/settings/components/GuardProtectionSection.vue'
import HelpSection from '@/features/settings/components/HelpSection.vue'
import KeyboardSection from '@/features/settings/components/KeyboardSection.vue'
import LangfuseSection from '@/features/settings/components/LangfuseSection.vue'
import NotificationsSection from '@/features/settings/components/NotificationsSection.vue'
import ReviewSection from '@/features/settings/components/ReviewSection.vue'
import TimeUsageSection from '@/features/settings/components/TimeUsageSection.vue'
import VersionSection from '@/features/settings/components/VersionSection.vue'
import { canDictateOrSpeak } from '@/features/voice/api/voice.api'
import VoiceSection from '@/features/voice/components/VoiceSection.vue'
import SettingsTree from '@/features/settings/components/SettingsTree.vue'
import { provideSettingFeedback } from '@/composables/useSettingFeedback'
import { helpContextOf } from '@/features/settings/model/help-context'
import { SETTINGS_SECTION_LABEL, SETTINGS_SECTION_LINE, settingsSectionOf } from '@/features/settings/model/settings-section'
import { useClaudeConnectionStore } from '@/features/claude/store/claudeConnection.store'

const route = useRoute()
const claudeConnection = useClaudeConnectionStore()
const { notice, clear: clearNotice } = provideSettingFeedback()
const needle = ref('')
const voiceAvailable = canDictateOrSpeak()
const section = computed(() => settingsSectionOf(typeof route.params.section === 'string' ? route.params.section : undefined, voiceAvailable))
const line = computed(() => SETTINGS_SECTION_LINE[section.value])
const helpTopic = computed(() => helpContextOf(typeof route.params.topic === 'string' ? route.params.topic : undefined).id)

function rereadConnectionChangedHere(): void {
  void claudeConnection.load().catch(() => undefined)
}

watch(section, clearNotice)
onUnmounted(rereadConnectionChangedHere)
</script>

<template>
  <TreeShell tree-label="Settings sections">
    <template #tree-top>
      <FindField v-model="needle" placeholder="Find a setting" label="Find a setting" />
    </template>
    <template #tree>
      <SettingsTree :needle="needle" :section="section" :topic="helpTopic" :voice-available="voiceAvailable" @clear="needle = ''" />
    </template>

    <Transition name="route-pane" @leave="(_element, done) => done()">
      <div :key="section" class="pane-page max-w-[1040px]" data-testid="settings-page">
        <PaneHeadline :title="SETTINGS_SECTION_LABEL[section]">
          <template #status>
            <p class="shrink-0 text-caption" role="status" data-testid="setting-feedback">
              <Transition name="fade-quick" @leave="(_element, done) => done()">
                <span v-if="notice" :key="notice.text" :class="notice.failed ? 'text-danger' : 'text-safe'">{{ notice.text }}</span>
              </Transition>
            </p>
          </template>
          <template v-if="line" #default>{{ line }}</template>
          <template v-if="section === 'profile'" #actions><DeveloperProfileBadge /></template>
        </PaneHeadline>

        <template v-if="section === 'sessions'">
          <SharedSessionSection />
          <div class="grid grid-cols-2 gap-4 @max-[940px]:grid-cols-1" data-testid="provider-columns">
            <ClaudeCodeSection />
            <CodexSection />
            <AntigravitySection />
          </div>
        </template>
        <VoiceSection v-else-if="section === 'talk'" />
        <DeveloperProfileSection v-else-if="section === 'profile'" />
        <GuardProtectionSection v-else-if="section === 'protections'" />
        <FormPanel v-else-if="section === 'traces'"><LangfuseSection /></FormPanel>
        <AppearanceSection v-else-if="section === 'appearance'" />
        <template v-else-if="section === 'review'">
          <ReviewSection />
          <NotificationsSection />
        </template>
        <TimeUsageSection v-else-if="section === 'time'" />
        <KeyboardSection v-else-if="section === 'keyboard'" />
        <DatabaseSection v-else-if="section === 'database'" />
        <FormPanel v-else-if="section === 'backups'"><BackupsSection /></FormPanel>
        <PictureCleanupPanel v-else-if="section === 'images'" />
        <HelpSection v-else-if="section === 'help'" :context-id="helpTopic" />
        <VersionSection v-else />
      </div>
    </Transition>
  </TreeShell>
</template>
