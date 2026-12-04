<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { useSendBackGuardStore } from '@/features/review/store/sendBackGuard.store'

const guard = useSendBackGuardStore()
const { pending, confirming } = storeToRefs(guard)
const taskTitle = computed(() => pending.value && 'taskTitle' in pending.value ? pending.value.taskTitle : null)
const feedback = ref('')

watch(pending, () => { feedback.value = '' })
</script>

<template>
  <Transition name="dialog">
    <AppDialog v-if="pending" label="Send back" :dismissible="!confirming" :role="taskTitle ? 'dialog' : 'alertdialog'" panel-class="max-w-[520px]" return-focus @dismiss="guard.cancel()">
      <form @submit.prevent="guard.confirm(feedback)">
        <div class="space-y-3 break-words p-5" data-testid="send-back-confirm">
          <h2 class="text-title font-semibold text-text">Send {{ pending.subject }} back?</h2>
          <p v-if="taskTitle" class="text-small text-text-muted">{{ taskTitle }}</p>
          <template v-if="taskTitle">
            <label for="review-feedback" class="block text-body font-medium text-text">Feedback <span class="font-normal text-text-muted">(optional)</span></label>
            <textarea
              id="review-feedback"
              v-model="feedback"
              rows="4"
              maxlength="20000"
              :readonly="confirming"
              class="focus-ring max-h-[35vh] w-full resize-y rounded-control border border-border-strong bg-canvas p-3 text-body text-text"
              placeholder="What should change on the next pass?"
              aria-describedby="send-back-effect"
              data-testid="send-back-feedback"
            />
            <p id="send-back-effect" class="text-small text-text-muted">The work reopens and the next session sees your feedback.</p>
          </template>
          <p v-else class="text-body leading-relaxed text-text-muted">It returns to the session as open work. Only a session can claim it again.</p>
        </div>
        <div class="flex flex-wrap justify-end gap-2 border-t border-border bg-canvas px-5 py-3">
          <AppButton variant="ghost" size="sm" :disabled="confirming" data-testid="send-back-cancel" @click="guard.cancel()">Keep it claimed</AppButton>
          <AppButton type="submit" variant="primary" size="sm" :disabled="confirming" :loading="confirming" data-testid="send-back-confirm-yes">Send back</AppButton>
        </div>
      </form>
    </AppDialog>
  </Transition>
</template>
