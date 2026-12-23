import { isTalkSession } from '@/features/talk/lib/talk-subject'
import type { TalkSubject } from '@/features/talk/model/talk'
import { useTalkStore } from '@/features/talk/store/talk.store'
import type { Terminal } from '@/features/claude/model/terminal'

/** Shows a chat about a project's whole knowledge in the Talk panel, its only home. False for any other session, left to the caller. */
export function useShowInTalk(): (session: Terminal) => boolean {
  const talk = useTalkStore()
  return (session) => {
    const subject: TalkSubject = { kind: 'knowledge', projectId: session.projectId }
    if (!isTalkSession(session, subject)) return false
    talk.open(subject)
    return true
  }
}
