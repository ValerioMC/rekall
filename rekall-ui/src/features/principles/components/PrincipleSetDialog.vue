<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppField from '@/components/ui/AppField.vue'
import AppInput from '@/components/ui/AppInput.vue'
import {
  PRINCIPLE_SET_DESCRIPTION_MAX,
  PRINCIPLE_SET_NAME_MAX,
  type PrincipleSet,
  type PrincipleSetInput
} from '@/features/principles/model/principles'

const props = withDefaults(
  defineProps<{
    existing?: PrincipleSet | null
    sending?: boolean
  }>(),
  { existing: null, sending: false }
)

const emit = defineEmits<{
  cancel: []
  submit: [input: PrincipleSetInput]
}>()

const name = ref(props.existing?.name ?? '')
const description = ref(props.existing?.description ?? '')
const isEditing = computed(() => props.existing !== null)
const canSubmit = computed(() => name.value.trim().length > 0 && !props.sending)

function submit(): void {
  if (!canSubmit.value) return
  emit('submit', {
    name: name.value.trim(),
    description: description.value.trim()
  })
}
</script>

<template>
  <AppDialog
    :label="isEditing ? 'Edit set' : 'New set'"
    panel-class="max-w-[440px]"
    return-focus
    @dismiss="emit('cancel')"
  >
    <form @submit.prevent="submit">
      <div class="space-y-4 p-5">
        <h2 class="text-title font-semibold text-text">{{ isEditing ? 'Edit set' : 'New set' }}</h2>

        <AppField label="Name" required>
          <template #default="{ fieldId }">
            <AppInput
              :id="fieldId"
              v-model="name"
              placeholder="Rust application"
              :maxlength="PRINCIPLE_SET_NAME_MAX"
              autofocus
              data-testid="set-dialog-name"
            />
          </template>
        </AppField>

        <AppField label="Short description">
          <template #default="{ fieldId }">
            <AppInput
              :id="fieldId"
              v-model="description"
              placeholder="What these rules are for"
              :maxlength="PRINCIPLE_SET_DESCRIPTION_MAX"
              data-testid="set-dialog-description"
            />
          </template>
        </AppField>
      </div>

      <div class="flex justify-end gap-2 border-t border-border bg-canvas px-5 py-3">
        <AppButton size="sm" variant="ghost" @click="emit('cancel')">Cancel</AppButton>
        <AppButton
          size="sm"
          variant="primary"
          type="submit"
          :disabled="!canSubmit"
          :loading="sending"
          data-testid="set-dialog-submit"
        >
          {{ isEditing ? 'Save set' : 'Create set' }}
        </AppButton>
      </div>
    </form>
  </AppDialog>
</template>
