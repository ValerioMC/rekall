import { computed, type ComputedRef } from 'vue'
import type { Project } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TalkSubject } from '@/features/talk/model/talk'
import type { ProjectId, TaskId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'

/** How the panel names its subject. `owner` stands beside the title: the task's code, or the project's name. */
export interface TalkHeading {
  readonly kind: TalkSubject['kind']
  readonly title: string
  readonly owner: string
  readonly about: string
  readonly project: Project | null
}

/** A record the catalog no longer holds is named as its session remembers it. */
export function useTalkHeading(subject: () => TalkSubject, session: () => Terminal): ComputedRef<TalkHeading> {
  const store = useConsoleStore()

  function taskHeading(taskId: TaskId): TalkHeading {
    const task = store.tasks.find(({ id }) => id === taskId)
    const code = task?.code ?? session().taskCode ?? ''
    return { kind: 'task', title: task?.title ?? session().taskTitle ?? 'Talk', owner: code, about: code, project: null }
  }

  function knowledgeHeading(projectId: ProjectId): TalkHeading {
    const project = store.projects.find(({ id }) => id === projectId) ?? null
    const owner = project?.title ?? session().projectLabel
    return { kind: 'knowledge', title: 'Knowledge base', owner, about: `the knowledge base of ${owner}`, project }
  }

  return computed(() => {
    const asked = subject()
    return asked.kind === 'task' ? taskHeading(asked.taskId) : knowledgeHeading(asked.projectId)
  })
}
