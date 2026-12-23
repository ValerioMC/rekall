import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useCurrentPlace } from '@/composables/useCurrentPlace'
import type { Project } from '@/features/catalog/model/catalog'
import * as componentsApi from '@/features/project/api/project-components.api'
import * as sectionsApi from '@/features/project/api/project-sections.api'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import type { TalkPlace } from '@/features/talk/model/talk'
import { asProjectId, asTaskId } from '@/model/branded'
import { router as appRouter } from '@/router'
import { useConsoleStore } from '@/stores/console.store'
import { component, page } from '../features/knowledge/knowledge-fixtures'
import { taskFixture } from '../support/taskFixture'

vi.mock('@/features/project/api/project-sections.api')
vi.mock('@/features/project/api/project-components.api')

const VEGA = asProjectId('p1')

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
    ['a page', 'page/s-1', 'Voice dictation'],
    ['the first page, when the tab names none', '', 'Voice dictation'],
    ['a component', 'component/ui', 'ui'],
    ['Where to find it', 'places', 'Where to find it'],
    ['Changes', 'changes/c-1', 'Changes']
  ])('names %s of a knowledge base by its own title, with the project’s anchor', async (_name, view, title) => {
    vi.mocked(sectionsApi.fetchProjectSections).mockResolvedValue([page('s-1', 'Voice dictation')])
    vi.mocked(sectionsApi.fetchSectionContexts).mockResolvedValue([])
    vi.mocked(componentsApi.fetchProjectComponents).mockResolvedValue([component('ui')])
    await Promise.all([useProjectSectionsStore().load(VEGA), useProjectComponentsStore().load(VEGA)])

    expect(await placeAt(`/projects/p1/knowledge/${view}`)).toMatchObject({ title: `Vega · Knowledge · ${title}`, context: 'acme', anchor: 'project:vega' })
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
