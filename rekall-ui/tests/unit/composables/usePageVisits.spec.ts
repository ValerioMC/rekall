import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createRouter, createWebHistory, type Router } from 'vue-router'
import { usePageVisits } from '@/composables/usePageVisits'
import { visitState, type PageVisit } from '@/common/shell/page-visit'
import { usePageVisitStore } from '@/stores/pageVisit.store'
import { asTaskId } from '@/model/branded'
import { installFakeBrowserHistory } from '../support/fakeBrowserHistory'

const VISIT: PageVisit = { taskId: asTaskId('t-1'), page: 'Deployment', linkIndex: 2, scrollTop: 340 }
const WRAPUP = '/task/t-1/wrapup'
const PAGE = '/projects/p-1/knowledge/page/s-1'

let router: Router
let host: VueWrapper
let transitionName: () => string | undefined
let restoreHistory: () => void

async function travel(delta: number): Promise<void> {
  router.go(delta)
  await flushPromises()
}

function openFromWrapup(): Promise<unknown> {
  return router.push({ path: PAGE, state: visitState(VISIT) })
}

beforeEach(async () => {
  restoreHistory = installFakeBrowserHistory()
  setActivePinia(createPinia())
  const screen = { template: '<div />' }
  router = createRouter({
    history: createWebHistory(),
    routes: [
      { path: '/task/:id/:tab?', name: 'task', component: screen },
      { path: '/:path(.*)*', name: 'other', component: screen }
    ]
  })
  await router.push(WRAPUP)
  host = mount(
    {
      setup() {
        const { routeTransition } = usePageVisits()
        transitionName = () => routeTransition().name
        return () => null
      }
    },
    { global: { plugins: [router] } }
  )
  await flushPromises()
})

afterEach(() => {
  host.unmount()
  restoreHistory()
  delete document.documentElement.dataset['motion']
})

describe('visits from a wrapup to a knowledge page', () => {
  it('moves forward to the page and back to the wrapup, and hands the visit over once', async () => {
    const visits = usePageVisitStore()

    await openFromWrapup()
    expect(transitionName()).toBe('visit-forward')
    expect(visits.arrived).toEqual(VISIT)

    await travel(-1)
    expect(transitionName()).toBe('visit-back')
    expect(visits.arrived).toBeNull()
    expect(visits.takeReturned(VISIT.taskId)).toEqual(VISIT)
    expect(visits.takeReturned(VISIT.taskId)).toBeNull()
  })

  it('leaves every other navigation as it is, Forward included', async () => {
    await router.push(PAGE)
    expect(transitionName()).toBe('route-pane')
    await travel(-1)
    expect(transitionName()).toBe('route-pane')

    await openFromWrapup()
    await travel(-1)
    await travel(1)

    expect(transitionName()).toBe('route-pane')
    expect(usePageVisitStore().arrived).toEqual(VISIT)
  })

  it('keeps the way back while the reader looks at another change, and drops it on a new entry', async () => {
    await openFromWrapup()

    await router.replace('/projects/p-1/knowledge/changes/c-2')
    expect(usePageVisitStore().arrived).toEqual(VISIT)

    await router.push('/projects/p-1/knowledge/places')
    expect(usePageVisitStore().arrived).toBeNull()
  })

  it('does not move under Reduced motion', async () => {
    document.documentElement.dataset['motion'] = 'reduced'

    await openFromWrapup()

    expect(transitionName()).toBe('route-pane')
  })
})
