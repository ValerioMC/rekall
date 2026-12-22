import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useCurrentPlace } from '@/composables/useCurrentPlace'
import type { Project } from '@/features/catalog/model/catalog'
import type { TalkPlace } from '@/features/talk/model/talk'
import { asProjectId, asTaskId } from '@/model/branded'
import { router as appRouter } from '@/router'
import { useConsoleStore } from '@/stores/console.store'
import { taskFixture } from '../support/taskFixture'

const Blank = { template: '<div />' }

async function placeAt(path: string): Promise<TalkPlace> {
  const { name, path: pattern } = appRouter.resolve(path).matched.at(-1)!
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: pattern, name, component: Blank }] })
  await router.push(path)
  const Reader = defineComponent({ setup: () => ({ place: useCurrentPlace() }), template: '<div />' })
  const wrapper = mount(Reader, { global: { plugins: [router] } })
  const { place } = wrapper.vm
  wrapper.unmount()
  return place
}

describe('the current place', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const store = useConsoleStore()
    store.tasks = [{ ...taskFixture(asTaskId('t-298')), code: 'RV-298', anchor: 'task:RV-298' }]
    store.projects = [{ id: asProjectId('p1'), title: 'Vega', companyName: 'acme', anchor: 'project:vega' } as Project]
  })

  it('is named as the history names it, with its full address', async () => {
    expect(await placeAt('/task/t-298/wrapup')).toEqual({
      title: 'RV-298 · Wrapup',
      context: 'acme / Vega',
      anchor: 'task:RV-298',
      address: '/task/t-298/wrapup'
    })
  })

  it.each([
    ['a task shown on the console', '/console?mode=tasks&task=t-298&pane=wrapup', 'task:RV-298'],
    ['a project page', '/projects/p1/knowledge', 'project:vega'],
    ['a project summary', '/summary/p1', 'project:vega'],
    ['a screen of no record', '/review', null],
    ['a task the catalog does not hold', '/task/t-gone', null]
  ])('carries the anchor of %s', async (_name, path, anchor) => {
    expect((await placeAt(path)).anchor).toBe(anchor)
  })
})
