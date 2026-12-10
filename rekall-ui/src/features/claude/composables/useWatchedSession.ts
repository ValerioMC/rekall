import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TerminalId } from '@/model/branded'

/**
 * The terminal a screen shows in its session sheet, kept in `?session=` so it survives a reload.
 * A chat session is watched full-size on the console instead.
 */
export function useWatchedSession() {
  const terminals = useTerminalStore()
  const route = useRoute()
  const router = useRouter()
  const openInPane = useOpenSessionInPane()
  const { run } = useAsyncAction()

  const watched = computed<Terminal | null>(
    () => terminals.terminals.find((terminal) => terminal.id === route.query.session && terminal.live && terminal.kind === 'TERMINAL') ?? null
  )

  function watchSession(id: TerminalId | null): void {
    const chatSession = terminals.terminals.find((terminal) => terminal.id === id && terminal.kind === 'CHAT')
    if (chatSession) {
      openInPane(chatSession)
      return
    }
    void router.replace({ query: { ...route.query, session: id ?? undefined } })
  }

  async function stopWatched(): Promise<void> {
    const terminal = watched.value
    if (!terminal) return
    watchSession(null)
    await run(() => terminals.close(terminal.id))
  }

  return { watched, watchSession, stopWatched }
}
