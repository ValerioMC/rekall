import { computed, type ComputedRef } from 'vue'
import { clashesAsDiscussion } from '@/features/claude/lib/page-discussion'
import type { Terminal } from '@/features/claude/model/terminal'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import type { TalkSubject } from '@/features/talk/model/talk'
import type { ProjectId, TaskId } from '@/model/branded'
import { sessionAtWork } from '@/model/session-at-work'
import { useConsoleStore } from '@/stores/console.store'

/** Why no talk can open on a subject now, or null. */
export function useTalkRefusal(subject: () => TalkSubject): ComputedRef<string | null> {
  const store = useConsoleStore()
  const terminals = useTerminalStore()
  const sections = useProjectSectionsStore()

  function taskRefusal(taskId: TaskId): string | null {
    const task = store.tasks.find(({ id }) => id === taskId)
    if (!task?.projectRepoFolder) return 'Set this project’s folder on its page to talk about this task.'
    if (sessionAtWork(task, store.steps, terminals.terminals)) return 'A session is working on this task. Talk opens when it stops.'
    if (terminals.liveTerminalForTask(taskId)) return 'A terminal session is open on this task. Close it to talk.'
    return null
  }

  function knowledgeRefusal(projectId: ProjectId): string | null {
    const project = store.projects.find(({ id }) => id === projectId)
    if (!project?.repoFolder) return 'Set this project’s folder in Settings to open a session from it.'
    if (hasNoPages(projectId)) return 'Talk and Restructure need at least one page.'
    if (terminals.terminals.some((session) => holdsProject(session, projectId))) return 'Another session is open on this project. Close it to talk.'
    return null
  }

  function hasNoPages(projectId: ProjectId): boolean {
    return sections.isLoaded(projectId) && sections.sectionsOf(projectId).length === 0
  }

  return computed(() => {
    const asked = subject()
    return asked.kind === 'task' ? taskRefusal(asked.taskId) : knowledgeRefusal(asked.projectId)
  })
}

function holdsProject(session: Terminal, projectId: ProjectId): boolean {
  return session.live && session.taskId === null && session.projectId === projectId && clashesAsDiscussion(session, { mode: 'DISCUSS_KNOWLEDGE' })
}
