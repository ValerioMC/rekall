import { computed, ref } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { canMove as canMoveInOrder, type Direction } from '@/features/project/lib/section-order'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import type { ProjectComponent, ProjectComponentInput } from '@/features/project/model/project-component'
import type { ProjectComponentId, ProjectId } from '@/model/branded'

/** What a person does to a project's components. `open` shows a component, or the tab itself when given `null`. */
export function useProjectComponentActions(projectId: () => ProjectId, open: (id: ProjectComponentId | null) => void) {
  const store = useProjectComponentsStore()
  const { run } = useAsyncAction()

  const components = computed(() => store.componentsOf(projectId()))
  const componentIds = computed(() => components.value.map((component) => component.id))
  const creating = ref(false)

  async function add(input: ProjectComponentInput): Promise<boolean> {
    creating.value = true
    const created = await run(() => store.create(projectId(), input), 'Component added')
    creating.value = false
    if (!created) return false
    open(created.id)
    return true
  }

  function canMove(id: ProjectComponentId, direction: Direction): boolean {
    return canMoveInOrder(componentIds.value, id, direction)
  }

  async function move(id: ProjectComponentId, direction: Direction): Promise<void> {
    await run(() => store.move(projectId(), id, direction))
  }

  async function remove(component: ProjectComponent): Promise<void> {
    const removed = await run(() => store.remove(projectId(), component.id).then(() => true), `Deleted ${component.name}`)
    if (removed) open(null)
  }

  return { components, creating, add, canMove, move, remove }
}
