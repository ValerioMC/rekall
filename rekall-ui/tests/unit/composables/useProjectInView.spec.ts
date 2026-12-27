import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useProjectInView } from '@/composables/useProjectInView'
import { asProjectId, asTaskId, type ProjectId } from '@/model/branded'
import { router as appRouter } from '@/router'
import { useConsoleStore } from '@/stores/console.store'
import { taskFixture } from '../support/taskFixture'

const Blank = { template: '<div />' }

async function projectAt(path: string): Promise<ProjectId | null> {
  const { name, path: pattern } = appRouter.resolve(path).matched.at(-1)!
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: pattern, name, component: Blank }] })
  await router.push(path)
  const Reader = defineComponent({ setup: () => ({ project: useProjectInView() }), template: '<div />' })
  const wrapper = mount(Reader, { global: { plugins: [router] } })
  const { project } = wrapper.vm
  wrapper.unmount()
  return project
}

describe('the project in view', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useConsoleStore().tasks = [{ ...taskFixture(asTaskId('t-298')), projectId: asProjectId('p1') }]
  })

  it.each([
    '/task/t-298/wrapup',
    '/console?mode=tasks&task=t-298',
    '/summary/p1',
    '/projects/p1/settings/talk'
  ])('is the project of what %s shows', async (path) => {
    expect(await projectAt(path)).toBe('p1')
  })

  it.each(['/projects', '/review', '/settings/talk', '/console', '/task/t-999'])('is none on %s', async (path) => {
    expect(await projectAt(path)).toBeNull()
  })
})
