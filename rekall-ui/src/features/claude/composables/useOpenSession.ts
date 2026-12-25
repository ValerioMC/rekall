import { useRouter } from 'vue-router'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useChatPaneShown } from '@/features/chat/composables/useChatPaneShown'
import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import { useTerminalPaneShown } from '@/features/claude/composables/useTerminalPaneShown'
import { opensBesideItsSubject } from '@/features/claude/lib/page-discussion'
import { sessionHomeLocation } from '@/features/claude/lib/session-home'
import type { Terminal } from '@/features/claude/model/terminal'

/**
 * A chat goes full-size on the console, a task's terminal floats above the dock (full-size beside a
 * shown session), a project's terminal opens in its own screen's session sheet, and a page
 * discussion, chat or terminal, opens beside the page it is about.
 */
export function useOpenSession(): (session: Terminal) => void {
  const terminals = useTerminalStore()
  const router = useRouter()
  const openInPane = useOpenSessionInPane()
  const terminalOnScreen = useTerminalPaneShown()
  const chatOnScreen = useChatPaneShown()
  return (session) => {
    if (session.kind === 'CHAT' && !opensBesideItsSubject(session)) {
      openInPane(session)
      return
    }
    if (!session.taskId) {
      void router.push(sessionHomeLocation(session, router.currentRoute.value))
      return
    }
    if (terminalOnScreen.value || chatOnScreen.value) openInPane(session)
    else terminals.float(session.id)
  }
}
