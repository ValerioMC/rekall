import { onUnmounted, type TransitionProps } from 'vue'
import { useRouter } from 'vue-router'
import { motionIsReduced } from '@/common/config/motion'
import { visitOf } from '@/common/shell/page-visit'
import { usePageVisitStore } from '@/stores/pageVisit.store'

const ROUTE_PANE: TransitionProps = { name: 'route-pane', onLeave: (_element, done) => done() }

/** Follows the router for visits from a wrapup, and says how the routed screen changes: as a visit, or as any other route. */
export function usePageVisits(): { routeTransition: () => TransitionProps } {
  const router = useRouter()
  const visits = usePageVisitStore()
  const history = router.options.history
  let delta: number | null = null

  visits.arrived = visitOf(history.state)
  onUnmounted(history.listen((_to, _from, info) => (delta = info.delta)))
  onUnmounted(
    router.afterEach((to, from, failure) => {
      const moved = delta
      delta = null
      if (!failure) visits.land({ visit: visitOf(history.state), to, from, delta: moved })
    })
  )

  function routeTransition(): TransitionProps {
    return visits.move && !motionIsReduced() ? { name: `visit-${visits.move}` } : ROUTE_PANE
  }

  return { routeTransition }
}
