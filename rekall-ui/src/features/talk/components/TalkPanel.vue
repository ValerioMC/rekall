<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { runsOnMac } from '@/common/shell/history-shortcut'
import CloseGlyph from '@/components/ui/CloseGlyph.vue'
import ProjectMark from '@/components/ui/ProjectMark.vue'
import { useCurrentPlace } from '@/composables/useCurrentPlace'
import { useModalGate } from '@/composables/useModalGate'
import { useChatReplies } from '@/features/chat/composables/useChatReplies'
import { useChatStore } from '@/features/chat/store/chat.store'
import type { Terminal } from '@/features/claude/model/terminal'
import TalkBar from '@/features/talk/components/TalkBar.vue'
import TalkControls from '@/features/talk/components/TalkControls.vue'
import TalkConversation from '@/features/talk/components/TalkConversation.vue'
import TalkDraft from '@/features/talk/components/TalkDraft.vue'
import TalkPointer from '@/features/talk/components/TalkPointer.vue'
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
import TalkVoiceKey from '@/features/talk/components/TalkVoiceKey.vue'
import { useAutoSend } from '@/features/talk/composables/useAutoSend'
import { useHeard } from '@/features/talk/composables/useHeard'
import { usePointing } from '@/features/talk/composables/usePointing'
import { useSpokenAnswers } from '@/features/talk/composables/useSpokenAnswers'
import { useStartTalk } from '@/features/talk/composables/useStartTalk'
import { useTalkHeading } from '@/features/talk/composables/useTalkHeading'
import { useTalkMicrophone } from '@/features/talk/composables/useTalkMicrophone'
import { useUnreadAnswers } from '@/features/talk/composables/useUnreadAnswers'
import { draftRows } from '@/features/talk/lib/draft-rows'
import { sendShortcutLabel, sendsTalk } from '@/features/talk/lib/send-shortcut'
import { answeredTurns, talkEntries, turnWasStopped } from '@/features/talk/lib/talk-entries'
import { talkMessage } from '@/features/talk/lib/talk-message'
import { voiceWaitsFor } from '@/features/talk/lib/turn'
import type { TalkSubject } from '@/features/talk/model/talk'
import { useTalkStore } from '@/features/talk/store/talk.store'
import ThreadApproval from '@/features/thread/components/ThreadApproval.vue'
import { usePeekedChat } from '@/features/thread/composables/usePeekedChat'

/**
 * The open talk, over every screen: the conversation with the subject's session, the draft and the
 * microphone. It never takes the focus or dims the page. Closing it leaves the session alive.
 */
const props = defineProps<{ subject: TalkSubject; session: Terminal }>()

const chat = useChatStore()
const talk = useTalkStore()
const place = useCurrentPlace()
const { isModalOpen } = useModalGate()

const typed = ref('')
const sheet = ref<HTMLElement | null>(null)
const bar = ref<InstanceType<typeof TalkBar> | null>(null)
const mac = runsOnMac(navigator.platform)

const heading = useTalkHeading(
  () => props.subject,
  () => props.session
)

const status = usePeekedChat(() => props.session)
const timeline = computed(() => chat.timelineOf(props.session.id))
const entries = computed(() => talkEntries(timeline.value, props.session.provider))
const { sendError, answerError, answeredDecision, stopRequested, pending, answering, send, stopTurn, answer } = useChatReplies(
  () => props.session,
  () => undefined
)

const { state: microphone, provisional, problem: microphoneProblem, listen, mute } = useTalkMicrophone(props.subject, () => props.session.projectId)
const { isPointing, target: pointedAt, start: startPointing, stop: stopPointing } = usePointing(() => sheet.value)
const { refusal, isOpening, start } = useStartTalk(() => props.subject)

const rows = computed(() => draftRows(talk.draft, place.value, provisional.value))
const takesMessages = computed(() => (status.value === 'idle' || status.value === 'working') && !chat.sending)
const hasSettledWords = computed(() => talk.canSend || typed.value.trim() !== '')
const { heard, hasFinished } = useHeard(() => provisional.value)
const { phase, fill, hold, sendNow } = useAutoSend({
  projectId: () => props.session.projectId,
  microphone: () => microphone.value,
  heard: () => heard.value,
  dottedWords: () => provisional.value,
  hasSettledWords: () => hasSettledWords.value,
  takesMessages: () => takesMessages.value && isModalOpen.value === 0,
  isPointing: () => isPointing.value,
  send: sendDraft
})
const waitsForLastWords = computed(() => phase.value !== null && provisional.value !== '')
const canSend = computed(() => takesMessages.value && (hasSettledWords.value || waitsForLastWords.value))

const { aloudIn, isReading, spoken, heardAnswers, problem: readingProblem, cutIn } = useSpokenAnswers({
  projectId: () => props.session.projectId,
  session: () => props.session.id,
  isReplayed: () => chat.isReplayed(props.session.id),
  isWorking: () => timeline.value.turn !== 'idle',
  wasStopped: () => turnWasStopped(timeline.value),
  entries: () => entries.value,
  requestId: () => pending.value?.requestId ?? null,
  mayStart: () => hasFinished.value && !voiceWaitsFor(phase.value)
})
const unread = useUnreadAnswers(
  () => answeredTurns(timeline.value),
  () => heardAnswers.value,
  () => talk.folded
)

function addTyped(): void {
  talk.hear(place.value, typed.value)
  typed.value = ''
}

async function sendDraft(): Promise<boolean> {
  if (!takesMessages.value || !hasSettledWords.value) return false
  addTyped()
  const sent = talk.draft
  const isSent = await send(talkMessage(sent, aloudIn.value))
  if (isSent) talk.clearSent(props.subject, sent)
  return isSent
}

function takeTurn(): void {
  if (isReading.value) cutIn()
  else sendNow()
}

function stopAnswer(): void {
  cutIn()
  void stopTurn()
}

function edit(id: string, words: string): void {
  talk.edit(id, words)
  hold()
}

function remove(id: string): void {
  talk.remove(id)
  hold()
}

watch(typed, (text) => {
  if (text !== '') hold()
})

async function fold(fromKeyboard: boolean): Promise<void> {
  const heldFocus = sheet.value?.contains(document.activeElement) ?? false
  talk.fold(fromKeyboard)
  await nextTick()
  if (heldFocus) bar.value?.focus()
}

async function unfold(fromKeyboard: boolean): Promise<void> {
  talk.unfold(fromKeyboard)
  await nextTick()
  sheet.value?.focus()
}

/** A bare key pressed in the panel is the panel's: the page under it has shortcuts of its own. */
function onPanelKey(event: KeyboardEvent): void {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  event.stopPropagation()
  if (event.key === 'Escape' && !event.isComposing) void fold(true)
}

function onTurnShortcut(event: KeyboardEvent): void {
  if (!sendsTalk(event, mac) || event.repeat || isModalOpen.value > 0) return
  if (!isReading.value && !canSend.value) return
  event.preventDefault()
  event.stopPropagation()
  takeTurn()
}

onMounted(() => document.addEventListener('keydown', onTurnShortcut, { capture: true }))
onBeforeUnmount(() => document.removeEventListener('keydown', onTurnShortcut, { capture: true }))
</script>

<template>
  <div class="talk-dock pointer-events-none fixed inset-0" :class="isPointing ? 'z-(--z-toast)' : 'z-(--z-overlay)'" data-testid="talk">
    <div class="@container/talk absolute inset-x-4 top-[calc(var(--spacing-header)+0.5rem)] bottom-14 flex flex-col items-end justify-end">
      <Transition name="talk-sheet" :css="!talk.instant" @before-leave="(element) => element.setAttribute('inert', '')">
        <section
          v-if="!talk.folded"
          ref="sheet"
          class="focus-ring pointer-events-auto flex max-h-[min(100%,37rem)] w-[26rem] max-w-full flex-col overflow-hidden rounded-card border border-border-strong bg-surface text-text-muted shadow-modal @max-[56rem]/talk:w-[22rem]"
          role="region"
          :aria-label="`Talk about ${heading.about}`"
          tabindex="-1"
          data-testid="talk-panel"
          @keydown="onPanelKey"
        >
          <header class="flex h-11 shrink-0 items-center gap-2 border-b border-border pr-1.5 pl-3.5">
            <h2 class="truncate text-body font-semibold text-text" :class="heading.kind === 'task' ? 'min-w-0 flex-1' : 'shrink-0'" :title="heading.title">{{ heading.title }}</h2>
            <span v-if="heading.kind === 'task'" class="shrink-0 font-mono text-caption text-text-subtle">{{ heading.owner }}</span>
            <span v-else class="ml-auto flex min-w-0 items-center gap-1.5 text-caption text-text-subtle" :title="heading.owner" data-testid="talk-project">
              <ProjectMark v-if="heading.project" :project-id="heading.project.id" :icon="heading.project.icon" :image-version="heading.project.iconImageVersion" :size="14" />
              <span class="truncate">{{ heading.owner }}</span>
            </span>
            <span class="flex shrink-0">
              <TalkVoiceKey class="talk-corner" :project-id="session.projectId" />
              <button type="button" class="talk-corner focus-ring" title="Fold" aria-label="Fold the talk" data-testid="talk-fold" @click="fold($event.detail === 0)">
                <TalkGlyph name="fold" class="!size-3.5" />
              </button>
              <button type="button" class="talk-corner focus-ring" title="Close" aria-label="Close the talk" data-testid="talk-close" @click="talk.close($event.detail === 0)">
                <CloseGlyph />
              </button>
            </span>
          </header>

          <TalkConversation :heading="heading" :project-id="session.projectId" :entries="entries" :provider="session.provider" :status="status" :stopping="stopRequested" :spoken="spoken" @stop="stopAnswer">
            <ThreadApproval
              v-if="pending"
              :key="pending.requestId"
              class="thread-arrive shrink-0"
              :request="pending"
              :provider="session.provider"
              :busy="answering"
              :decision="answeredDecision"
              :error="answerError"
              compact
              :take-focus="false"
              @allow="answer(true)"
              @deny="answer(false)"
            />
          </TalkConversation>

          <TalkDraft v-if="rows.length > 0" :rows="rows" @edit="edit" @remove="remove" @focusin="hold" />

          <TalkControls
            v-model="typed"
            :project-id="session.projectId"
            :place="place"
            :microphone="microphone"
            :microphone-problem="microphoneProblem"
            :pointing="isPointing"
            :can-send="canSend"
            :sending="chat.sending"
            :send-error="sendError"
            :send-shortcut="sendShortcutLabel(mac)"
            :ended="status === 'ended'"
            :restart-refusal="refusal"
            :restarting="isOpening"
            :phase="phase"
            :fill="fill"
            :reading="isReading"
            :reading-problem="readingProblem"
            :asks-approval="pending !== null"
            @add="addTyped"
            @turn="takeTurn"
            @wait="hold"
            @listen="listen"
            @mute="mute"
            @point="isPointing ? stopPointing() : startPointing()"
            @restart="start()"
          />
        </section>
      </Transition>
    </div>
    <Transition name="talk-bar" :css="!talk.instant">
      <TalkBar
        v-if="talk.folded"
        ref="bar"
        :heading="heading"
        :microphone="microphone"
        :phase="phase"
        :fill="fill"
        :working="status === 'working'"
        :reading="isReading"
        :not-sent="sendError !== null"
        :unread="unread"
        :asks-approval="pending !== null"
        @unfold="unfold"
      />
    </Transition>
    <TalkPointer v-if="isPointing" :target="pointedAt" />
  </div>
</template>

<style scoped>
.talk-corner {
  display: grid;
  flex: none;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: var(--radius-control);
  color: var(--color-text-subtle);
  transition:
    background-color var(--motion-quick) ease,
    color var(--motion-quick) ease;
}

.talk-corner:hover {
  background: var(--color-surface-raised);
  color: var(--color-text);
}
</style>
