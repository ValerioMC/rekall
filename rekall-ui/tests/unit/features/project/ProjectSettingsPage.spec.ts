import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ProjectSettingsPage from '@/features/project/components/ProjectSettingsPage.vue'
import type { Project } from '@/features/catalog/model/catalog'
import type { ProjectId } from '@/model/branded'
import { installStorage } from '../../support/memoryStorage'
import { installVoice } from '../voice/support'

const replace = vi.fn()

vi.mock('vue-router', () => ({ useRouter: () => ({ replace }) }))

const project = { id: 'p-1' as ProjectId, title: 'CFA Pure' } as Project

function openPage(segment?: string): VueWrapper {
  return mount(ProjectSettingsPage, {
    props: { project, segment },
    global: { stubs: { ProjectGeneralPane: true, KnowledgeSettings: true, RouterLink: RouterLinkStub } }
  })
}

function openPaneOf(page: VueWrapper): string | undefined {
  return page.get('[aria-current="page"]').attributes('data-testid')
}

enableAutoUnmount(afterEach)

describe('the settings pane the address names', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    installVoice()
    replace.mockReset()
  })

  afterEach(() => {
    delete window.rekallDesktop
  })

  it('opens Talk and dictation from its address', () => {
    const page = openPage('talk')

    expect(openPaneOf(page)).toBe('settings-rail-talk')
    expect(page.find('[data-testid="project-voice-settings"]').exists()).toBe(true)
  })

  it.each([undefined, 'billing'])('opens General for the address segment %s', (segment) => {
    expect(openPaneOf(openPage(segment))).toBe('settings-rail-general')
  })

  it('replaces the address when another pane is picked in the rail', async () => {
    const page = openPage()

    await page.get('[data-testid="settings-rail-talk"]').trigger('click')

    expect(replace).toHaveBeenCalledWith('/projects/p-1/settings/talk')
  })

  it('leaves Talk and dictation out where the Mac neither dictates nor speaks', () => {
    delete window.rekallDesktop

    const page = openPage('talk')

    expect(page.find('[data-testid="settings-rail-talk"]').exists()).toBe(false)
    expect(openPaneOf(page)).toBe('settings-rail-general')
  })
})
