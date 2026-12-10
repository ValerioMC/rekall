import type { PageDiscussionTarget, Terminal } from '@/features/claude/model/terminal'

export function sameDiscussion(
  first: PageDiscussionTarget | null | undefined,
  second: PageDiscussionTarget | null | undefined
): boolean {
  return first?.kind === second?.kind && first?.id === second?.id
}

/** A page discussion never shares the project's session with another subject or mode, in either direction. */
export function clashesAsDiscussion(
  running: Pick<Terminal, 'discussion'>,
  asked: { readonly mode?: string; readonly discussion?: PageDiscussionTarget }
): boolean {
  const askedTarget = asked.mode === 'DISCUSS_PAGE' ? asked.discussion : undefined
  if (!askedTarget && !running.discussion) return false
  return !sameDiscussion(askedTarget, running.discussion)
}
