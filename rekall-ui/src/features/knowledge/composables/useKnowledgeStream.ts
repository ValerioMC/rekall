import { onScopeDispose } from 'vue'
import { subscribeToFrame } from '@/common/stream/consoleEventStream'
import { KnowledgeStreamEventSchema } from '@/features/knowledge/api/schemas/knowledge-event.schema'
import type { ProjectId } from '@/model/branded'

/** The `knowledge` frames of the console's event stream: a project's proposed changes or read tasks changed. */
export function useKnowledgeStream(onChange: (projectId: ProjectId) => void): void {
  const unsubscribe = subscribeToFrame('knowledge', (event) => {
    let payload: unknown
    try {
      payload = JSON.parse((event as MessageEvent<string>).data)
    } catch {
      return
    }
    const parsed = KnowledgeStreamEventSchema.safeParse(payload)
    if (parsed.success) onChange(parsed.data.projectId)
  })
  onScopeDispose(unsubscribe)
}
