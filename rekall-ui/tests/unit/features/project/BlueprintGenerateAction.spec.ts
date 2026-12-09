import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import BlueprintGenerateAction from '@/features/project/components/BlueprintGenerateAction.vue'
import { openTerminal } from '@/features/claude/api/terminal.api'
import { useToastStore } from '@/stores/toast.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'
import type { ProjectId } from '@/model/branded'

vi.mock('@/features/claude/api/terminal.api', () => ({
  openTerminal: vi.fn(),
  fetchTerminals: vi.fn(),
  closeTerminal: vi.fn(),
  sendTerminalInput: vi.fn()
}))

const PROJECT = 'p-1' as ProjectId

let pinia: Pinia

function render(repoFolder: string | null): VueWrapper {
  const project = { id: PROJECT, title: 'Vega', anchor: 'project:vega', repoFolder } as unknown as Project
  return mount(BlueprintGenerateAction, { props: { project }, global: { plugins: [pinia] } })
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  vi.mocked(openTerminal).mockResolvedValue({ id: 't-1', kind: 'TERMINAL' } as unknown as Terminal)
})

describe('BlueprintGenerateAction', () => {
  it('opens a blueprint session on the project and says its proposal waits for review', async () => {
    const action = render('/work')

    await action.get('[data-testid="blueprint-generate"]').trigger('click')
    await flushPromises()

    expect(openTerminal).toHaveBeenCalledWith({ projectId: PROJECT }, expect.objectContaining({ mode: 'BLUEPRINT' }))
    expect(useToastStore().toasts.map((toast) => toast.message)).toEqual([
      'A session is writing the blueprint of Vega. It waits for your review in Knowledge > Changes.'
    ])
  })

  it('offers no session without a project folder, and says why', () => {
    const action = render(null)

    expect(action.get('[data-testid="blueprint-generate"]').attributes('disabled')).toBeDefined()
    expect(action.get('[data-testid="blueprint-generate-frame"]').attributes('title')).toContain("Set this project's folder")
  })
})
