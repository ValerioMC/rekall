import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ProjectRepositoryGroup from '@/features/project/components/ProjectRepositoryGroup.vue'
import * as catalogApi from '@/features/catalog/api/catalog.api'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { ProjectId } from '@/model/branded'

vi.mock('@/features/catalog/api/catalog.api', () => ({ fetchProjectRepository: vi.fn() }))

const project = (
  id: string,
  repoFolder: string | null,
  autoCommit = false,
  mainBranch: string | null = null,
  pullRequestFlow = false,
  livePreview = false
): Project =>
  ({ id: id as ProjectId, title: id, repoFolder, autoCommit, mainBranch, pullRequestFlow, livePreview }) as unknown as Project

let wrapper: VueWrapper | null = null
let saveFolder: ReturnType<typeof vi.fn>
let saveAutoCommit: ReturnType<typeof vi.fn>
let saveMainBranch: ReturnType<typeof vi.fn>
let savePullRequestFlow: ReturnType<typeof vi.fn>
let saveLivePreview: ReturnType<typeof vi.fn>

function render(initial: Project): VueWrapper {
  wrapper = mount(ProjectRepositoryGroup, { props: { project: initial } })
  return wrapper
}

beforeEach(() => {
  vi.useFakeTimers()
  setActivePinia(createPinia())
  vi.mocked(catalogApi.fetchProjectRepository).mockReset().mockResolvedValue({ repository: false } as never)
  const store = useConsoleStore()
  saveFolder = vi.fn().mockResolvedValue(undefined)
  saveAutoCommit = vi.fn().mockResolvedValue(undefined)
  store.saveProjectRepoFolder = saveFolder as never
  store.saveProjectAutoCommit = saveAutoCommit as never
  saveMainBranch = vi.fn().mockResolvedValue(undefined)
  store.saveProjectMainBranch = saveMainBranch as never
  savePullRequestFlow = vi.fn().mockResolvedValue(undefined)
  store.saveProjectPullRequestFlow = savePullRequestFlow as never
  saveLivePreview = vi.fn().mockResolvedValue(undefined)
  store.saveProjectLivePreview = saveLivePreview as never
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
})

describe('the repository group', () => {
  it('shows the folder and asks git about it once', async () => {
    const group = render(project('p-1', '/work/vega'))
    await flushPromises()

    expect((group.get('[data-testid="project-repo-folder"]').element as HTMLInputElement).value).toBe('/work/vega')
    expect(catalogApi.fetchProjectRepository).toHaveBeenCalledOnce()
    expect(catalogApi.fetchProjectRepository).toHaveBeenCalledWith('p-1')
  })

  it('saves a typed folder after a pause, then asks git about it again', async () => {
    const group = render(project('p-1', null))
    await flushPromises()

    await group.get('[data-testid="project-repo-folder"]').setValue('/work/new')
    vi.advanceTimersByTime(700)
    await flushPromises()

    expect(saveFolder).toHaveBeenCalledWith('p-1', '/work/new')
    expect(catalogApi.fetchProjectRepository).toHaveBeenCalledTimes(2)
  })

  it('saves a pending folder to the project it was typed for when another one opens', async () => {
    const group = render(project('p-1', null))
    await group.get('[data-testid="project-repo-folder"]').setValue('/work/one')

    await group.setProps({ project: project('p-2', '/work/two') })
    await flushPromises()

    expect(saveFolder).toHaveBeenCalledWith('p-1', '/work/one')
    expect((group.get('[data-testid="project-repo-folder"]').element as HTMLInputElement).value).toBe('/work/two')
  })

  it('shows the main branch and saves a typed one when the field is left', async () => {
    const group = render(project('p-1', '/work/vega', false, 'develop'))
    await flushPromises()
    const field = group.get('[data-testid="project-main-branch"]')
    expect((field.element as HTMLInputElement).value).toBe('develop')

    await field.setValue('main')
    await field.trigger('blur')

    expect(saveMainBranch).toHaveBeenCalledWith('p-1', 'main')
  })

  it('does not save a main branch that was left as it was', async () => {
    const group = render(project('p-1', '/work/vega', false, 'develop'))
    await flushPromises()

    await group.get('[data-testid="project-main-branch"]').trigger('blur')

    expect(saveMainBranch).not.toHaveBeenCalled()
  })

  it('shows the pull request flow as the project has it and saves the opposite when it is switched', async () => {
    const group = render(project('p-1', '/work/vega', false, 'main', false))
    await flushPromises()
    const toggle = group.get('[data-testid="pull-request-flow-switch"]')
    expect(toggle.attributes('aria-checked')).toBe('false')

    await toggle.trigger('click')

    expect(savePullRequestFlow).toHaveBeenCalledWith('p-1', true)
  })

  it('turns the pull request flow off when it is on', async () => {
    const group = render(project('p-1', '/work/vega', false, 'main', true))
    await flushPromises()
    const toggle = group.get('[data-testid="pull-request-flow-switch"]')
    expect(toggle.attributes('aria-checked')).toBe('true')

    await toggle.trigger('click')

    expect(savePullRequestFlow).toHaveBeenCalledWith('p-1', false)
  })

  it('tells the person why the server refused the pull request flow', async () => {
    savePullRequestFlow.mockRejectedValue(new Error('Choose a GitHub or GitLab connection as this project\'s task manager first.'))
    const group = render(project('p-1', '/work/vega', false, 'main', false))
    await flushPromises()

    await group.get('[data-testid="pull-request-flow-switch"]').trigger('click')
    await flushPromises()

    expect(useToastStore().toasts.map((toast) => toast.message)).toEqual([expect.stringContaining('task manager')])
  })

  it('toggles live frontend preview and calls saveProjectLivePreview', async () => {
    const group = render(project('p-1', '/work/vega', false, 'main', false, false))
    await flushPromises()
    const toggle = group.get('[data-testid="live-preview-switch"] button[role="switch"]')
    expect(toggle.attributes('aria-checked')).toBe('false')

    await toggle.trigger('click')
    await flushPromises()

    expect(saveLivePreview).toHaveBeenCalledWith('p-1', true)
  })
})
