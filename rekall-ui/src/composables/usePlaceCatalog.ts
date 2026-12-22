import type { PlaceCatalog } from '@/common/shell/history-place'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import { useConsoleStore } from '@/stores/console.store'

/** Reads what the console holds now to name a place by. */
export function usePlaceCatalog(): () => PlaceCatalog {
  const store = useConsoleStore()
  const sections = useProjectSectionsStore()
  const components = useProjectComponentsStore()
  return () => ({
    loaded: !store.isLoading,
    tasks: store.tasks,
    projects: store.projects,
    companies: store.companies,
    documents: store.documents,
    sectionsOf: sections.sectionsOf,
    componentsOf: components.componentsOf
  })
}
