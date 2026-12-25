import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { queryOf, returnToFromQuery, viewFromQuery } from '@/features/connection/lib/connection-route'
import type { ConnectionKind } from '@/features/connection/model/connection'
import { asConnectionId, type CompanyId, type ConnectionId } from '@/model/branded'

interface HubPlace {
  readonly id: ConnectionId | null
  readonly kind: ConnectionKind | null
  readonly companyId: CompanyId | null
}

/**
 * The hub's state, kept in the URL so a reload, a link and the back button all land on the same
 * view: the open connection in the path, the company it is narrowed to and the way back in the
 * query. The system is in the query only while no connection says it.
 */
export function useConnectionsRoute() {
  const route = useRoute()
  const router = useRouter()

  const selectedId = computed<ConnectionId | null>(() => {
    const id = route.params.id
    return typeof id === 'string' && id !== '' ? asConnectionId(id) : null
  })
  const view = computed(() => viewFromQuery(route.query))
  const returnTo = computed(() => returnToFromQuery(route.query))
  const isOnHub = computed(() => route.name === 'connections')

  function locationOf(place: HubPlace) {
    const kind = place.id ? null : place.kind
    return { name: 'connections', params: { id: place.id ?? undefined }, query: queryOf({ companyId: place.companyId, kind }, returnTo.value) }
  }

  function linkTo(id: ConnectionId) {
    return locationOf({ id, kind: null, companyId: view.value.companyId })
  }

  async function open(id: ConnectionId | null, kind: ConnectionKind | null = null): Promise<void> {
    await router.push(locationOf({ id, kind, companyId: view.value.companyId }))
  }

  async function settle(place: HubPlace): Promise<void> {
    await router.replace(locationOf(place))
  }

  return { selectedId, view, returnTo, isOnHub, linkTo, open, settle }
}
