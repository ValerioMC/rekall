<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import ProviderField from '@/features/settings/components/ProviderField.vue'
import ProviderPanel from '@/features/settings/components/ProviderPanel.vue'
import SessionPermissionSwitch from '@/features/settings/components/SessionPermissionSwitch.vue'
import {
  antigravityPreferences,
  setAntigravityModel,
  setAntigravitySkipPermissions
} from '@/common/config/session-launch'
import { useAntigravityStore } from '@/features/antigravity/store/antigravity.store'
import { useToastStore } from '@/stores/toast.store'

const antigravity = useAntigravityStore()
const toast = useToastStore()
const { setup, models } = storeToRefs(antigravity)
const loading = ref(true)
const installing = ref(false)
const setupFailed = ref(false)
const modelsFailed = ref(false)
const saved = antigravityPreferences()
const model = ref(saved.model)
const skipPermissions = ref(saved.skipPermissions)

const modelOptions = computed(() => {
  const offered = models.value.map((item) => ({ value: item.model, label: item.displayName }))
  if (model.value !== 'default' && !offered.some((item) => item.value === model.value)) {
    offered.push({ value: model.value, label: model.value })
  }
  return [{ value: 'default', label: 'Account default' }, ...offered]
})

async function load(): Promise<void> {
  loading.value = true
  setupFailed.value = false
  modelsFailed.value = false
  try {
    await antigravity.loadSetup()
    if (setup.value?.status !== 'CLI_MISSING') {
      await antigravity.loadModels().catch(() => {
        modelsFailed.value = true
      })
    }
  } catch {
    setupFailed.value = true
  } finally {
    loading.value = false
  }
}

async function connect(): Promise<void> {
  installing.value = true
  try {
    await antigravity.install()
  } catch (failure: unknown) {
    toast.notifyError(failure)
  } finally {
    installing.value = false
  }
}

function chooseModel(value: string): void {
  model.value = value
  setAntigravityModel(value)
}

function chooseSkipPermissions(value: boolean): void {
  skipPermissions.value = value
  setAntigravitySkipPermissions(value)
}

onMounted(() => void load())
</script>

<template>
  <ProviderPanel provider="ANTIGRAVITY" data-testid="antigravity-settings">
    <template v-if="!loading && setup && !setupFailed" #status>
      <Transition name="fade-quick" @leave="(_element, done) => done()">
        <AppBadge :key="setup.status" :tone="setup.status === 'CONNECTED' ? 'safe' : 'neutral'" dot data-testid="antigravity-status">
          <template v-if="setup.status === 'CONNECTED'">Connected</template>
          <template v-else-if="setup.status === 'CLI_MISSING'">CLI missing</template>
          <template v-else>Not connected</template>
        </AppBadge>
      </Transition>
    </template>
    <template v-if="!loading && !setupFailed && setup?.status === 'NOT_CONNECTED'" #action>
      <AppButton size="sm" variant="secondary" :loading="installing" data-testid="antigravity-install" @click="connect">
        Connect Antigravity
      </AppButton>
    </template>

    <div v-if="loading" class="px-5 py-3.5">
      <div class="skeleton h-20 rounded-control" aria-hidden="true" />
    </div>

    <template v-else-if="setup && !setupFailed">
      <p class="px-5 py-3.5 text-small leading-relaxed text-text-muted">
        <template v-if="setup.status === 'CONNECTED'">New Antigravity sessions can use Rekall’s MCP tools and /rekall.</template>
        <template v-else-if="setup.status === 'CLI_MISSING'">Install the Antigravity CLI (agy) and sign in to start Antigravity sessions.</template>
        <template v-else>Registers the Rekall MCP server and installs the /rekall skill.</template>
      </p>

      <ProviderField label="Model" field-id="antigravity-model">
        <template #control="{ describedBy }">
          <AppSelect
            id="antigravity-model"
            :model-value="model"
            :options="modelOptions"
            :described-by="describedBy"
            data-testid="antigravity-model"
            @update:model-value="chooseModel"
          />
        </template>
        <Transition name="fade-quick" @leave="(_element, done) => done()">
          <div v-if="modelsFailed" key="failed" class="flex flex-wrap items-center gap-2">
            <p role="status">Couldn’t read the Antigravity model catalog.</p>
            <AppButton size="sm" variant="secondary" @click="load">Retry</AppButton>
          </div>
          <p v-else key="hint">The models your Antigravity CLI offers; Account default leaves your own setting alone.</p>
        </Transition>
      </ProviderField>

      <SessionPermissionSwitch
        label="Open sessions without permission prompts"
        :model-value="skipPermissions"
        data-testid="antigravity-skip-permissions"
        @update:model-value="chooseSkipPermissions"
      >
        Adds <code class="font-mono text-text-muted">--dangerously-skip-permissions</code>. Antigravity edits, runs and
        deletes without asking first.
      </SessionPermissionSwitch>

      <p class="border-t border-border px-5 py-3 text-small leading-relaxed text-text-subtle">
        A queued Antigravity task keeps the model you confirm and the permission setting in effect when you add it.
      </p>
    </template>

    <div v-else class="flex flex-col items-start gap-3 px-5 py-3.5 text-small text-text-subtle">
      <p>Couldn’t read the Antigravity configuration.</p>
      <AppButton size="sm" variant="secondary" @click="load">Retry</AppButton>
    </div>
  </ProviderPanel>
</template>
