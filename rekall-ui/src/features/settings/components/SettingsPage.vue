<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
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
import DeveloperProfileSection from '@/features/settings/components/DeveloperProfileSection.vue'
import GuardProtectionSection from '@/features/settings/components/GuardProtectionSection.vue'
import HelpSection from '@/features/settings/components/HelpSection.vue'
import KeyboardSection from '@/features/settings/components/KeyboardSection.vue'
import LangfuseSection from '@/features/settings/components/LangfuseSection.vue'
import NotificationsSection from '@/features/settings/components/NotificationsSection.vue'
import ReviewSection from '@/features/settings/components/ReviewSection.vue'
import TimeUsageSection from '@/features/settings/components/TimeUsageSection.vue'
import VersionSection from '@/features/settings/components/VersionSection.vue'
import { nativeVoice } from '@/features/voice/api/voice.api'
import VoiceSection from '@/features/voice/components/VoiceSection.vue'
import SettingsTree from '@/features/settings/components/SettingsTree.vue'
import { helpContextOf } from '@/features/settings/model/help-context'
import { SETTINGS_SECTION_LABEL, settingsSectionOf } from '@/features/settings/model/settings-section'
import { useClaudeConnectionStore } from '@/features/claude/store/claudeConnection.store'

/** Settings at `/settings/:section?/:topic?`: a searchable tree of sections beside the one open; Help takes a topic from the tree. */
const route = useRoute()
const claudeConnection = useClaudeConnectionStore()
const needle = ref('')
const voiceAvailable = nativeVoice() !== null
const section = computed(() => settingsSectionOf(typeof route.params.section === 'string' ? route.params.section : undefined, voiceAvailable))
const helpTopic = computed(() => helpContextOf(typeof route.params.topic === 'string' ? route.params.topic : undefined).id)

// Settings is where the Claude registration gets repaired or changed by hand, so read it again on leaving.
onUnmounted(() => void claudeConnection.load().catch(() => undefined))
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
        <PaneHeadline :title="SETTINGS_SECTION_LABEL[section]" />
        <HelpSection v-if="section === 'help'" :context-id="helpTopic" />
        <DatabaseSection v-else-if="section === 'general'" />
        <AppearanceSection v-else-if="section === 'appearance'" />
        <DeveloperProfileSection v-else-if="section === 'profile'" />
        <template v-else-if="section === 'review'">
          <ReviewSection />
          <NotificationsSection />
        </template>
        <template v-else-if="section === 'sessions'">
          <SharedSessionSection />
          <div class="grid grid-cols-2 gap-4 @max-[940px]:grid-cols-1" data-testid="provider-columns">
            <ClaudeCodeSection />
            <CodexSection />
            <AntigravitySection />
          </div>
          <GuardProtectionSection />
        </template>
        <VoiceSection v-else-if="section === 'voice'" />
        <TimeUsageSection v-else-if="section === 'time'" />
        <template v-else-if="section === 'data'">
          <PictureCleanupPanel />
          <div class="grid grid-cols-2 items-start gap-4 @max-[940px]:grid-cols-1">
            <FormPanel title="Backups"><BackupsSection class="p-5" /></FormPanel>
            <FormPanel title="Langfuse"><LangfuseSection class="p-5" /></FormPanel>
          </div>
        </template>
        <KeyboardSection v-else-if="section === 'keyboard'" />
        <VersionSection v-else />
      </div>
    </Transition>
  </TreeShell>
</template>
