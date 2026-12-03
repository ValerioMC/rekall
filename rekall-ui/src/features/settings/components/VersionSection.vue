<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import { useUpdateStore } from '@/features/settings/store/update.store'

const update = useUpdateStore()
const failure = ref<string | null>(null)

async function checkNow(): Promise<void> {
  failure.value = null
  try {
    await update.check(true)
  } catch (caught) {
    failure.value = caught instanceof Error ? caught.message : String(caught)
  }
}

onMounted(() => {
  if (update.status === null) void checkNow()
})
</script>

<template>
  <FormPanel title="Version" aria-label="Version">
    <div class="p-5">
    <div class="flex items-center gap-3">
      <span class="font-mono text-small text-text" data-testid="version-current">
        Rekall {{ update.status ? `v${update.status.current}` : '…' }}
      </span>
      <AppButton size="sm" variant="secondary" :loading="update.checking" data-testid="version-check" @click="checkNow">
        Check for updates
      </AppButton>
    </div>

    <Transition name="disclosure" @leave="(_element, done) => done()">
      <p v-if="failure" key="failure" class="mt-2.5 text-small text-danger" role="alert">{{ failure }}</p>

      <div
        v-else-if="update.latest"
        key="available"
        class="mt-3 flex items-center gap-3 rounded-control border border-accent-deep bg-accent-soft px-3.5 py-3"
        data-testid="version-available"
      >
        <span class="min-w-0 flex-1 text-small text-text">
          Rekall <strong class="font-semibold">{{ update.latest.version }}</strong> is available.
        </span>
        <AppButton
          v-if="update.installsItself"
          variant="primary"
          size="sm"
          :loading="update.installing"
          data-testid="version-install"
          @click="update.install"
        >
          {{ update.installing ? 'Installing…' : 'Install' }}
        </AppButton>
        <a
          v-else-if="update.downloadHref"
          :href="update.downloadHref"
          target="_blank"
          rel="noopener noreferrer"
          class="focus-ring key-gold inline-flex h-7 items-center justify-center rounded-key px-3 text-caption font-semibold whitespace-nowrap select-none"
          data-testid="version-download"
        >
          Download
        </a>
      </div>
    </Transition>
    <Transition name="fade-quick" @leave="(_element, done) => done()">
      <p v-if="update.installFailure" class="mt-2.5 text-small leading-relaxed text-danger" role="alert">
        The install did not finish: {{ update.installFailure }}. The button now opens the download instead.
      </p>
    </Transition>

    <Transition name="fade-quick" @leave="(_element, done) => done()">
      <p v-if="!failure && update.status?.check === 'UP_TO_DATE'" key="up-to-date" class="mt-2.5 flex items-center gap-2 text-small">
        <AppBadge tone="safe" dot>Up to date</AppBadge>
        <span class="text-text-subtle">This is the latest published version.</span>
      </p>
      <p v-else-if="!failure && update.status?.check === 'DISABLED'" key="disabled" class="mt-2.5 text-caption text-text-subtle">
        Update checks are turned off (<code>rekall.update-check.enabled</code>).
      </p>
      <p v-else-if="!failure && update.status?.check === 'UNAVAILABLE'" key="unavailable" class="mt-2.5 text-caption text-text-subtle">
        The latest release could not be reached. Try again in a moment.
      </p>
      <p v-else-if="!update.installFailure" key="idle" class="mt-2.5 text-caption leading-relaxed text-text-subtle">
        Rekall checks when it starts and offers a newer version in a dialog.
      </p>
    </Transition>
    </div>
  </FormPanel>
</template>
