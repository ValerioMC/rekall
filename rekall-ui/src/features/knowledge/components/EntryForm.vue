<script setup lang="ts">
import { computed, onMounted, reactive, ref, useId } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppSelect, { type SelectOption } from '@/components/ui/AppSelect.vue'
import type { EntryErrors } from '@/features/knowledge/lib/entry-draft'
import type { EntryInput } from '@/features/knowledge/model/entry'

/** The fields of one entry, to add or edit it. It holds its own draft until the entry is saved. */
const props = defineProps<{
  draft: EntryInput
  adding: boolean
  pages: readonly SelectOption[]
  connections: readonly SelectOption[]
  errors: EntryErrors
  saving: boolean
}>()

const emit = defineEmits<{ submit: [input: EntryInput]; cancel: [] }>()

const id = useId()
const values = reactive<{ -readonly [Key in keyof EntryInput]: EntryInput[Key] }>({ ...props.draft })
const nameInput = ref<HTMLInputElement | null>(null)
const connectionOptions = computed<readonly SelectOption[]>(() => [{ value: '', label: 'None' }, ...props.connections])

onMounted(() => nameInput.value?.focus())
</script>

<template>
  <form class="@container" novalidate data-testid="entry-form" @submit.prevent="emit('submit', { ...values })" @keydown.esc.stop.prevent="emit('cancel')">
    <div class="grid grid-cols-1 gap-3 @[560px]:grid-cols-6">
      <label class="grid content-start gap-1 text-caption font-semibold text-text-muted @[560px]:col-span-2">
        Name
        <input
          ref="nameInput"
          v-model="values.name"
          maxlength="200"
          autocomplete="off"
          placeholder="Payments dashboard"
          class="field text-text h-(--spacing-control) w-full rounded-control px-2.5 text-body font-normal"
          :aria-invalid="errors.name ? true : undefined"
          :aria-describedby="errors.name ? `${id}-name` : undefined"
          data-testid="entry-name"
        />
        <span v-if="errors.name" :id="`${id}-name`" class="text-small font-normal text-danger" role="alert" data-testid="entry-name-error">{{ errors.name }}</span>
      </label>
      <label class="grid content-start gap-1 text-caption font-semibold text-text-muted @[560px]:col-span-3">
        Address: a URL, a command or a path
        <input
          v-model="values.address"
          maxlength="1000"
          autocomplete="off"
          spellcheck="false"
          placeholder="https://"
          class="field text-text h-(--spacing-control) w-full rounded-control px-2.5 font-mono text-small font-normal"
          :aria-invalid="errors.address ? true : undefined"
          :aria-describedby="errors.address ? `${id}-address` : undefined"
          data-testid="entry-address-field"
        />
        <span v-if="errors.address" :id="`${id}-address`" class="text-small font-normal text-danger" role="alert" data-testid="entry-address-error">{{ errors.address }}</span>
      </label>
      <label class="grid content-start gap-1 text-caption font-semibold text-text-muted">
        Environment
        <input v-model="values.environment" maxlength="60" autocomplete="off" placeholder="none" class="field text-text h-(--spacing-control) w-full rounded-control px-2.5 text-body font-normal" data-testid="entry-environment" />
      </label>
      <label class="grid content-start gap-1 text-caption font-semibold text-text-muted @[560px]:col-span-6">
        Note
        <input v-model="values.note" maxlength="500" autocomplete="off" placeholder="What you see there" class="field text-text h-(--spacing-control) w-full rounded-control px-2.5 text-body font-normal" data-testid="entry-note" />
      </label>
      <div class="grid content-start gap-1 @[560px]:col-span-3">
        <label class="text-caption font-semibold text-text-muted" :for="`${id}-page`">Page</label>
        <AppSelect :id="`${id}-page`" v-model="values.sectionId" :options="pages" data-testid="entry-page" />
      </div>
      <div class="grid content-start gap-1 @[560px]:col-span-3">
        <label class="text-caption font-semibold text-text-muted" :for="`${id}-connection`">Connection</label>
        <AppSelect :id="`${id}-connection`" v-model="values.projectConnectionId" :options="connectionOptions" data-testid="entry-connection" />
      </div>
      <p v-if="errors.form" class="text-small text-danger @[560px]:col-span-6" role="alert" data-testid="entry-form-error">{{ errors.form }}</p>
      <div class="flex flex-wrap items-center justify-end gap-2 @[560px]:col-span-6">
        <p class="min-w-0 flex-1 basis-48 text-caption text-text-subtle">The credential stays in Connections. An address holding one is refused.</p>
        <AppButton size="sm" variant="ghost" data-testid="entry-cancel" @click="emit('cancel')">Cancel</AppButton>
        <AppButton type="submit" size="sm" variant="primary" :loading="saving" data-testid="entry-save">{{ adding ? 'Add entry' : 'Save entry' }}</AppButton>
      </div>
    </div>
  </form>
</template>
