import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { launchChoices } from '@/common/config/session-launch'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useOpenSession } from '@/features/claude/composables/useOpenSession'
import { sameDiscussion } from '@/features/claude/lib/page-discussion'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { NO_FOLDER } from '@/features/knowledge/composables/useKnowledgeSessions'
import type { Project } from '@/features/catalog/model/catalog'
import type { PageDiscussionTarget, Terminal } from '@/features/claude/model/terminal'

/**
 * The project's page discussion: starting one on a saved page or a waiting proposal, finding the
 * live one, and showing or hiding it beside the page. The shown session is kept in `?session=`.
 */
export function useKnowledgeDiscussion(project: () => Project) {
  const terminals = useTerminalStore()
  const route = useRoute()
  const router = useRouter()
  const openSession = useOpenSession()
  const { run, isRunning: launching } = useAsyncAction()

  const refusal = computed(() => (project().repoFolder ? null : NO_FOLDER))
  const live = computed<Terminal | null>(
    () =>
      terminals.terminals.find(
        (terminal) => terminal.live && terminal.projectId === project().id && terminal.discussion
      ) ?? null
  )
  const shown = computed<Terminal | null>(() =>
    live.value && live.value.id === route.query.session ? live.value : null
  )

  function isLiveOn(target: PageDiscussionTarget): boolean {
    return live.value !== null && sameDiscussion(live.value.discussion, target)
  }

  async function discuss(target: PageDiscussionTarget): Promise<void> {
    if (launching.value) return
    const opened = await run(() =>
      terminals.openForProject(project().id, { ...launchChoices(), mode: 'DISCUSS_PAGE', discussion: target })
    )
    if (opened) openSession(opened)
  }

  function showLive(): void {
    if (live.value) openSession(live.value)
  }

  function hide(): void {
    void router.replace({ query: { ...route.query, session: undefined } })
  }

  return { refusal, launching, live, shown, isLiveOn, discuss, showLive, hide }
}
