import type { PageDiscussionTarget, Terminal, TerminalMode } from '@/features/claude/model/terminal'

export function sameDiscussion(
  first: PageDiscussionTarget | null | undefined,
  second: PageDiscussionTarget | null | undefined
): boolean {
  return first?.kind === second?.kind && first?.id === second?.id
}

const DISCUSSION_MODES: ReadonlySet<TerminalMode> = new Set(['DISCUSS_PAGE', 'DISCUSS_KNOWLEDGE', 'DISCUSS_PRINCIPLE'])

export function opensBesideItsSubject(session: Pick<Terminal, 'mode' | 'discussion'>): boolean {
  return session.discussion !== undefined || session.mode === 'DISCUSS_PRINCIPLE'
}

/** A discussion of a page or of the whole knowledge base never shares the project's session with another subject or mode, in either direction. */
export function clashesAsDiscussion(
  running: Pick<Terminal, 'mode' | 'discussion'>,
  asked: { readonly mode?: TerminalMode; readonly discussion?: PageDiscussionTarget }
): boolean {
  const askedMode = asked.mode ?? 'WORK'
  if (!DISCUSSION_MODES.has(askedMode) && !DISCUSSION_MODES.has(running.mode)) return false
  if (askedMode === 'DISCUSS_PRINCIPLE') return true
  return askedMode !== running.mode || !sameDiscussion(asked.discussion, running.discussion)
}
