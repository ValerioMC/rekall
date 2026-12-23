import { onScopeDispose } from 'vue'
import { subscribeToFrame } from '@/common/stream/consoleEventStream'
import { PrincipleStreamEventSchema } from '@/features/principles/api/schemas/principles.schema'
import type { PrincipleStreamEvent } from '@/features/principles/model/principles'

/**
 * The `principle` frames of the console's event stream: a shared set or principle changed
 * (`projectId: null`), or a project changed its own principles or its choice (`projectId` set).
 */
export function usePrincipleStream(onChange: (event: PrincipleStreamEvent) => void): void {
  const unsubscribe = subscribeToFrame('principle', (event) => {
    let payload: unknown
    try {
      payload = JSON.parse((event as MessageEvent<string>).data)
    } catch {
      return
    }
    const parsed = PrincipleStreamEventSchema.safeParse(payload)
    if (parsed.success) onChange(parsed.data)
  })
  onScopeDispose(unsubscribe)
}
