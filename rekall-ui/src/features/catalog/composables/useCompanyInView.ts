import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useConsoleStore } from '@/stores/console.store'
import type { Company } from '@/features/catalog/model/catalog'

/** The company `/companies/:id?` shows: the one its address names, or the first when it names none. */
export function useCompanyInView() {
  const store = useConsoleStore()
  const route = useRoute()
  return computed<Company | null>(() => {
    if (route.name !== 'companies') return null
    if (!route.params.id) return store.companies[0] ?? null
    return store.companies.find((company) => company.id === route.params.id) ?? null
  })
}
