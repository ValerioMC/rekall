import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { launchChoices } from '@/common/config/session-launch'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useChatSessionStream } from '@/features/chat/composables/useChatSessionStream'
import { useOpenSession } from '@/features/claude/composables/useOpenSession'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { placeTermsOf, requestOf, type DiscussionStart } from '@/features/principles/lib/principle-discussion'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import type { Terminal } from '@/features/claude/model/terminal'
import type { PrincipleSetId, PrincipleTopicId } from '@/model/branded'

export interface DiscussionPreset {
  readonly setId: PrincipleSetId | null
  readonly topicId: PrincipleTopicId | null
}

export function usePrincipleDiscussion() {
  const terminals = useTerminalStore()
  const { languages, topics } = storeToRefs(usePrincipleLibraryStore())
  const route = useRoute()
  const router = useRouter()
  const openSession = useOpenSession()
  const { run, isRunning: launching } = useAsyncAction()

  const preset = ref<DiscussionPreset | null>(null)
  const idea = ref('')

  const live = computed(() =>
    terminals.terminals
      .filter((terminal) => terminal.live && terminal.mode === 'DISCUSS_PRINCIPLE')
      .sort((first, second) => second.startedAt.localeCompare(first.startedAt))
  )
  const shown = computed<Terminal | null>(() => live.value.find((terminal) => terminal.id === route.query.session) ?? null)
  const starting = computed(() => (shown.value ? null : preset.value))

  function isDiscussion(session: string): boolean {
    return live.value.some((terminal) => terminal.id === session)
  }

  async function hide(): Promise<void> {
    await router.replace({ query: { ...route.query, session: undefined } })
  }

  async function begin(next: DiscussionPreset): Promise<void> {
    if (shown.value) await hide()
    preset.value = next
  }

  function giveUp(): void {
    preset.value = null
  }

  async function start(asked: DiscussionStart): Promise<void> {
    if (launching.value) return
    const opened = await run(() =>
      terminals.openForProject(asked.projectId, {
        ...launchChoices(),
        mode: 'DISCUSS_PRINCIPLE',
        request: requestOf(asked),
        principle: placeTermsOf(asked, languages.value, topics.value)
      })
    )
    if (!opened) return
    giveUp()
    idea.value = ''
    openSession(opened)
  }

  useChatSessionStream()

  watch(shown, (session) => {
    if (session) giveUp()
  })

  return { live, shown, starting, idea, launching, isDiscussion, begin, giveUp, start, show: openSession, hide }
}
