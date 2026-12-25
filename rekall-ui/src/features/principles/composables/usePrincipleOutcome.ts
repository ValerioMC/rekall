import { computed, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { usePrincipleStream } from '@/features/principles/composables/usePrincipleStream'
import { outcomeOf, savedSince } from '@/features/principles/lib/principle-outcome'
import { choiceOf, takeWhole } from '@/features/principles/lib/project-choice'
import { ownPrinciplesOf } from '@/features/principles/lib/project-layers'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { useProjectPrinciplesStore } from '@/features/principles/store/projectPrinciples.store'
import type { Terminal } from '@/features/claude/model/terminal'
import type { PrincipleSet } from '@/features/principles/model/principles'

export function usePrincipleOutcome(session: () => Terminal | null) {
  const { sets, topics } = storeToRefs(usePrincipleLibraryStore())
  const projects = useProjectPrinciplesStore()
  const { run, isRunning: following } = useAsyncAction()

  const projectId = computed(() => session()?.projectId ?? null)
  const saved = computed(() => {
    const open = session()
    if (!open || !projects.isLoaded(open.projectId)) return []
    const own = ownPrinciplesOf(projects.principlesOf(open.projectId).groups)
    return savedSince(open.startedAt, { sets: sets.value, topics: topics.value, own })
  })
  const outcome = computed(() => {
    const [latest] = saved.value
    if (!latest || !projectId.value) return null
    return outcomeOf(latest, sets.value, choiceOf(projects.principlesOf(projectId.value)))
  })
  const earlier = computed(() => saved.value.slice(1))

  async function follow(set: PrincipleSet): Promise<void> {
    const id = projectId.value
    if (!id || following.value) return
    await run(async () => {
      const current = await projects.load(id)
      return projects.replaceAdoption(id, takeWhole(choiceOf(current), set))
    })
  }

  watch(
    projectId,
    (id) => {
      if (id) void run(() => projects.load(id))
    },
    { immediate: true }
  )

  usePrincipleStream((event) => {
    if (projectId.value) void projects.applyEvent(event.projectId, projectId.value).catch(() => undefined)
  })

  return { outcome, earlier, following, follow }
}
