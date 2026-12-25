import type { LibraryPrinciple, PrincipleInput } from '@/features/principles/model/principles'
import type { PrincipleSetId, PrincipleTopicId } from '@/model/branded'

export interface PrincipleDraft {
  readonly title: string
  readonly bodyMarkdown: string
  readonly setId: string | null
  readonly topicId: PrincipleTopicId | null
}

/** Only what differs from the stored principle, so a save never rewrites what was not touched. */
export function changesOf(principle: LibraryPrinciple, setId: PrincipleSetId, draft: PrincipleDraft): PrincipleInput {
  const title = draft.title.trim()
  return {
    ...(title !== principle.title ? { title } : {}),
    ...(draft.bodyMarkdown !== principle.bodyMarkdown ? { bodyMarkdown: draft.bodyMarkdown } : {}),
    ...(draft.topicId && draft.topicId !== principle.topicId ? { topicId: draft.topicId } : {}),
    ...(draft.setId && draft.setId !== setId ? { setId: draft.setId as PrincipleSetId } : {})
  }
}
