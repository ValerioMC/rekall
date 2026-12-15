import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ProjectBlueprintPane from '@/features/project/components/ProjectBlueprintPane.vue'
import ProjectComponentPane from '@/features/project/components/ProjectComponentPane.vue'
import ProjectSectionPane from '@/features/project/components/ProjectSectionPane.vue'
import { useConsoleStore } from '@/stores/console.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { ProjectConnection } from '@/features/connection/model/connection'
import type { ProjectComponent } from '@/features/project/model/project-component'
import type { ProjectSection } from '@/features/project/model/project-section'
import { asConnectionId, asProjectComponentId, asProjectConnectionId, asProjectId, asProjectSectionId, asSectionContextId } from '@/model/branded'

const PROJECT_ID = asProjectId('p-1')
const SECTION = { id: asProjectSectionId('s-1'), projectId: PROJECT_ID, contextId: asSectionContextId('c-1'), title: 'Layers', bodyMarkdown: 'Text', position: 0, updatedAt: '2026-10-08T10:00:00Z' } as ProjectSection
const COMPONENT = { id: asProjectComponentId('k-1'), projectId: PROJECT_ID, name: 'api', folder: '/work/api', summary: 'About', description: 'Text', position: 0, updatedAt: '2026-10-08T10:00:00Z' } as ProjectComponent

vi.mock('@/components/ui/AsyncMarkdownEditor', () => ({
  AsyncMarkdownEditor: {
    props: ['modelValue', 'connections'],
    emits: ['update:modelValue'],
    template: '<div data-testid="markdown" :data-connection="connections?.[0]?.label" />'
  }
}))

const stubs = {
  ExportDialog: { props: ['project', 'initial'], template: '<div data-testid="export-dialog" :data-initial="JSON.stringify(initial)" />' },
  ProjectComponentOutline: true,
  HistoryKey: true,
  FolderPickerButton: true,
  TaskWidthMenu: true
}

function projectWith(blueprintMarkdown: string | null): Project {
  return { id: PROJECT_ID, title: 'Vega', companyName: 'VFORGE', anchor: 'project:vega', repoFolder: null, blueprintMarkdown } as unknown as Project
}

let pinia: Pinia
let wrapper: VueWrapper | null = null

function mountPane(component: unknown, props: Record<string, unknown>, project: Project = projectWith('The blueprint.')): VueWrapper {
  useConsoleStore().projects = [project]
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:path(.*)*', component: ProjectBlueprintPane }] })
  wrapper = mount(component as never, { props, global: { plugins: [pinia, router], stubs } } as never)
  return wrapper
}

async function pickExport(pane: VueWrapper, menu: string): Promise<void> {
  await pane.get(`[data-testid="${menu}"]`).trigger('click')
  await pane.findAll('[data-testid="popover-menu-item"]').find((item) => item.text() === 'Export')!.trigger('click')
  await flushPromises()
}

const SHEET_PROPS = { project: projectWith(null), canMoveUp: false, canMoveDown: false, versionCount: 0 }
const SECTION_PROPS = { ...SHEET_PROPS, section: SECTION, contexts: [], pages: [], connections: null, entryCount: 0 }
const COMPONENT_PROPS = { ...SHEET_PROPS, component: COMPONENT }

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.spyOn(useProjectSectionsStore(), 'ensureLoaded').mockResolvedValue(undefined)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('the blueprint pane', () => {
  it('opens the export dialog with the blueprint ticked', async () => {
    const pane = mountPane(ProjectBlueprintPane, { project: projectWith('The blueprint.') })

    await pane.get('[data-testid="export-action"]').trigger('click')
    await flushPromises()

    expect(JSON.parse(pane.get('[data-testid="export-dialog"]').attributes('data-initial') ?? '')).toEqual({ blueprint: true, sectionIds: [], componentIds: [] })
  })

  it('disables Export and says why when the blueprint is blank', () => {
    const pane = mountPane(ProjectBlueprintPane, { project: projectWith(null) }, projectWith(null))

    expect(pane.get('[data-testid="export-action"]').attributes('disabled')).toBeDefined()
    expect(pane.get('[data-testid="export-action-frame"]').attributes('title')).toBe('The blueprint is empty.')
  })
})

describe('the page pane', () => {
  it('passes project connections to the editor in both modes', async () => {
    const staging: ProjectConnection = {
      id: asProjectConnectionId('binding-1'),
      connectionId: asConnectionId('connection-1'),
      projectId: PROJECT_ID,
      kind: 'KUBERNETES',
      title: 'Staging cluster',
      label: 'staging-cluster',
      baseUrl: null,
      kubeContext: 'staging',
      target: 'checkout',
      taskManager: false,
      credentialSetAt: null
    }
    const pane = mountPane(ProjectSectionPane, { ...SECTION_PROPS, connections: [staging] })

    await flushPromises()
    expect(pane.get('[data-testid="section-page"] [data-testid="markdown"]').attributes('data-connection')).toBe(staging.label)

    await pane.get('[data-testid="section-mode-write"]').trigger('click')
    await flushPromises()
    expect(pane.get('[data-testid="markdown"]').attributes('data-connection')).toBe(staging.label)
  })

  it('opens the export dialog with this page ticked', async () => {
    const pane = mountPane(ProjectSectionPane, SECTION_PROPS)

    await pickExport(pane, 'section-menu')

    expect(JSON.parse(pane.get('[data-testid="export-dialog"]').attributes('data-initial') ?? '')).toEqual({ blueprint: false, sectionIds: ['s-1'], componentIds: [] })
  })

  it('saves a draft that is still waiting before it opens the dialog', async () => {
    const store = useProjectSectionsStore()
    const update = vi.fn(async () => SECTION)
    store.update = update as never
    const pane = mountPane(ProjectSectionPane, SECTION_PROPS)

    await pane.get('[data-testid="section-mode-write"]').trigger('click')
    await flushPromises()
    await pane.get('[data-testid="section-title"]').setValue('Layers, revised')
    await pickExport(pane, 'section-menu')

    expect(update).toHaveBeenCalledWith(SECTION.id, { title: 'Layers, revised', bodyMarkdown: 'Text' })
    expect(pane.find('[data-testid="export-dialog"]').exists()).toBe(true)
  })

  it('says how long the page is in its menu', async () => {
    const pane = mountPane(ProjectSectionPane, SECTION_PROPS)

    await pane.get('[data-testid="section-menu"]').trigger('click')

    expect(pane.get('[data-testid="popover-menu-list"]').text()).toContain('4 of 100,000 characters')
  })
})

describe('the component pane', () => {
  it('opens the export dialog with this component ticked', async () => {
    const pane = mountPane(ProjectComponentPane, COMPONENT_PROPS)

    await pickExport(pane, 'component-menu')

    expect(JSON.parse(pane.get('[data-testid="export-dialog"]').attributes('data-initial') ?? '')).toEqual({ blueprint: false, sectionIds: [], componentIds: ['k-1'] })
  })
})
