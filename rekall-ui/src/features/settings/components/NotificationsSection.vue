<script setup lang="ts">
import { ref } from 'vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import {
  canNotify,
  notificationsEnabled,
  requestNotificationPermission,
  setNotificationsEnabled
} from '@/common/native/notify'

const enabled = ref(notificationsEnabled())
const refused = ref(false)
const available = canNotify()

// The browser grants permission only from a click, which is why it is asked here and nowhere else.
async function toggle(value: boolean): Promise<void> {
  enabled.value = value
  setNotificationsEnabled(value)
  refused.value = value ? !(await requestNotificationPermission()) : false
}
</script>

<template>
  <FormPanel title="Notifications" aria-label="Notifications">
    <div class="flex items-start justify-between gap-6 px-5 py-3.5">
      <div class="min-w-0">
        <p class="text-body font-medium text-text">Notify me while Rekall is in the background</p>
        <Transition name="fade-quick" @leave="(_element, done) => done()">
          <p
            id="notifications-hint"
            :key="!available ? 'unavailable' : refused ? 'refused' : 'ready'"
            class="mt-0.5 max-w-[70ch] text-small leading-relaxed"
            :class="refused ? 'text-warn' : 'text-text-subtle'"
            :role="refused ? 'status' : undefined"
          >
            <template v-if="!available">This window cannot post notifications.</template>
            <template v-else-if="refused">
              The system refused. Allow notifications for Rekall in its settings, then turn this on again.
            </template>
            <template v-else>
              A notification for work a session claims, and for the end of a search or deletion of unused images. Claimed work
              joins the Review list (the checklist icon in the top bar) either way. Stored on this machine, not in the database.
            </template>
          </p>
        </Transition>
      </div>
      <AppSwitch
        :model-value="enabled"
        label="Notify me while Rekall is in the background"
        described-by="notifications-hint"
        data-testid="notify-claims"
        @update:model-value="toggle"
      />
    </div>
  </FormPanel>
</template>
