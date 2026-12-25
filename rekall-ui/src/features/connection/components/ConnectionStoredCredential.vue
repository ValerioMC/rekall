<script setup lang="ts">
import { computed, toRef } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import CopyGlyph from '@/components/ui/CopyGlyph.vue'
import EyeGlyph from '@/components/ui/EyeGlyph.vue'
import { useRevealedCredential } from '@/features/connection/composables/useRevealedCredential'
import { credentialNoun } from '@/features/connection/lib/credential-draft'
import type { Connection } from '@/features/connection/model/connection'

/** The stored credential, hidden like a password until the eye is pressed, with a button to copy it. Once shown it can be edited and stored again. */
const props = defineProps<{ connection: Connection }>()

const HIDDEN_MASK = '••••••••••••'
const ROW = 'grid w-full grid-cols-[72px_minmax(0,1fr)_32px_32px] items-start gap-x-0.5'

const { revealed, visible, loading, saving, copied, secretInput, emailInput, userInput, changed, canSave, toggle, copy, save, discardEdit } = useRevealedCredential(toRef(props, 'connection'))

const noun = computed(() => (revealed.value?.user != null ? 'password' : credentialNoun(props.connection.kind)))
const multiline = computed(() => (revealed.value?.kubeconfig != null || secretInput.value.includes('\n')))
</script>

<template>
  <div class="flex min-w-0 flex-col items-end gap-2" :class="visible ? 'basis-full pb-1' : 'flex-1'" data-testid="stored-credential">
    <div v-if="visible && revealed?.email" :class="ROW">
      <label class="pt-2 text-caption text-text-subtle" for="stored-credential-email">Email</label>
      <input
        id="stored-credential-email"
        :value="emailInput"
        type="text"
        autocomplete="off"
        spellcheck="false"
        class="field text-text h-(--spacing-control) min-w-0 rounded-control px-3 text-body"
        data-testid="stored-credential-email"
        @input="emailInput = ($event.target as HTMLInputElement).value"
      />
      <AppButton
        variant="quiet"
        size="icon"
        class="col-start-4"
        aria-label="Copy email"
        title="Copy email"
        data-testid="copy-stored-email"
        @click="copy('email')"
      >
        <CopyGlyph :copied="copied === 'email'" />
      </AppButton>
    </div>
    <div v-if="visible && revealed?.user" :class="ROW">
      <label class="pt-2 text-caption text-text-subtle" for="stored-credential-user">User</label>
      <input
        id="stored-credential-user"
        :value="userInput"
        type="text"
        autocomplete="off"
        spellcheck="false"
        class="field text-text h-(--spacing-control) min-w-0 rounded-control px-3 text-body"
        data-testid="stored-credential-user"
        @input="userInput = ($event.target as HTMLInputElement).value"
      />
      <AppButton
        variant="quiet"
        size="icon"
        class="col-start-4"
        aria-label="Copy user"
        title="Copy user"
        data-testid="copy-stored-user"
        @click="copy('user')"
      >
        <CopyGlyph :copied="copied === 'user'" />
      </AppButton>
    </div>
    <div :class="visible ? ROW : 'flex items-center gap-0.5'">
      <label v-if="visible" class="pt-2 text-caption text-text-subtle first-letter:uppercase" for="stored-credential-secret">{{ noun }}</label>
      <input
        v-if="!visible"
        :value="HIDDEN_MASK"
        type="password"
        readonly
        tabindex="-1"
        autocomplete="off"
        :aria-label="`Stored ${noun}, hidden`"
        class="w-28 min-w-0 border-0 bg-transparent text-right font-mono text-caption text-text-muted outline-none"
        data-testid="stored-credential-secret"
      />
      <textarea
        v-else-if="multiline"
        id="stored-credential-secret"
        :value="secretInput"
        rows="8"
        spellcheck="false"
        class="field text-text min-w-0 rounded-control px-3 py-2 font-mono text-caption"
        data-testid="stored-credential-secret"
        @input="secretInput = ($event.target as HTMLTextAreaElement).value"
      />
      <input
        v-else
        id="stored-credential-secret"
        :value="secretInput"
        type="text"
        autocomplete="off"
        spellcheck="false"
        class="field text-text h-(--spacing-control) min-w-0 rounded-control px-3 font-mono text-body"
        data-testid="stored-credential-secret"
        @input="secretInput = ($event.target as HTMLInputElement).value"
      />
      <AppButton
        variant="quiet"
        size="icon"
        :loading="loading"
        :aria-label="visible ? `Hide ${noun}` : `Show ${noun}`"
        :title="visible ? `Hide ${noun}` : `Show ${noun}`"
        data-testid="toggle-stored-credential"
        @click="toggle"
      >
        <EyeGlyph :shown="visible" />
      </AppButton>
      <AppButton
        variant="quiet"
        size="icon"
        :aria-label="`Copy ${noun}`"
        :title="`Copy ${noun}`"
        data-testid="copy-stored-credential"
        @click="copy('secret')"
      >
        <CopyGlyph :copied="copied === 'secret'" />
      </AppButton>
    </div>
    <div v-if="visible && changed" class="flex justify-end gap-2">
      <AppButton size="sm" variant="ghost" data-testid="discard-stored-credential" @click="discardEdit">Cancel</AppButton>
      <AppButton size="sm" variant="primary" :disabled="!canSave" :loading="saving" data-testid="save-stored-credential" @click="save">
        Store {{ noun }}
      </AppButton>
    </div>
  </div>
</template>
