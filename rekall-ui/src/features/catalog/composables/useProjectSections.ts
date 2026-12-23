import { computed, onMounted, watch, type ComputedRef } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useConnectionsStore } from '@/features/connection/store/connections.store'
import { useDeploymentGraphsStore } from '@/features/graph/store/deploymentGraphs.store'
import { useDiagramStore } from '@/features/diagram/store/diagram.store'
import { useKnowledgeChangesStore } from '@/features/knowledge/store/changes.store'
import { useProjectPrinciplesStore } from '@/features/principles/store/projectPrinciples.store'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import { sectionRows, type SectionRow } from '@/features/catalog/lib/project-sections'
import type { Project } from '@/features/catalog/model/catalog'
import type { TaskRow } from '@/features/task/model/task-row'
import { projectComposition } from '@/features/catalog/lib/project-composition'

/** The rows of a project's sections ledger, with the stores behind them read again for the project in view. */
export function useProjectSections(
  project: ComputedRef<Project | null>,
  rows: ComputedRef<readonly TaskRow[]>
): ComputedRef<SectionRow[]> {
  const pages = useProjectSectionsStore()
  const components = useProjectComponentsStore()
  const graphs = useDeploymentGraphsStore()
  const diagrams = useDiagramStore()
  const connections = useConnectionsStore()
  const changes = useKnowledgeChangesStore()
  const principles = useProjectPrinciplesStore()
  const { run } = useAsyncAction()

  function loadProject(): void {
    const shown = project.value
    if (!shown) return
    void run(() =>
      Promise.all([
        pages.load(shown.id),
        components.load(shown.id),
        graphs.load(shown.id),
        connections.loadProject(shown.id),
        changes.loadCounts(),
        principles.load(shown.id),
        diagrams.loaded ? Promise.resolve() : diagrams.load()
      ])
    )
  }

  onMounted(loadProject)
  watch(() => project.value?.id, loadProject)

  return computed(() => {
    const shown = project.value
    if (!shown) return []
    const composition = projectComposition(rows.value)
    return sectionRows({
      openTasks: rows.value.filter((row) => row.kind !== 'filed').length,
      waitingTasks: rows.value.filter((row) => row.needs > 0).length,
      underWayTasks: composition.active,
      hasBlueprint: Boolean(shown.blueprintMarkdown?.trim()),
      pages: pages.sectionsOf(shown.id).length,
      components: components.componentsOf(shown.id).length,
      pendingChanges: changes.pendingCountOf(shown.id),
      principles: principles.countOf(shown.id),
      diagrams: diagrams.summaries.filter((summary) => summary.projectId === shown.id).length,
      graphs: graphs.graphsOf(shown.id).length,
      bindings: connections
        .projectConnectionsOf(shown.id)
        .map((binding) => ({ label: binding.label, hasCredential: binding.credentialSetAt !== null })),
      hasFolder: shown.repoFolder !== null,
      taskKey: shown.taskKey,
      autoCommit: shown.autoCommit
    })
  })
}
