import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import StepPrinciplesField from '@/features/steps/components/StepPrinciplesField.vue'
import { patchStep } from '@/features/steps/api/steps.api'
import { nameOptions } from '@/features/steps/lib/step-principles'
import type { TaskStep, TaskStepState } from '@/features/steps/model/task-step'
import type { PrincipleGroup } from '@/features/principles/model/principles'
import type { PrincipleSetId, TaskStepId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'

vi.mock('@/features/steps/api/steps.api')

function group(name: string, language: string | null, general = false): PrincipleGroup {
  return { origin: { kind: 'SET', id: name as PrincipleSetId, name, language, general, adopted: true }, principles: [] }
}

const offered = nameOptions([
  group('General', null, true),
  group('Rust', null),
  group('Axum', 'Rust'),
  group('Vue', 'TypeScript'),
  { origin: { kind: 'PROJECT' }, principles: [] }
])

function step(principles: readonly string[], state: TaskStepState = 'OPEN'): TaskStep {
  return { id: 's1' as TaskStepId, taskId: 't1', state, principles, updatedAt: '2026-12-27T10:00:00Z' } as unknown as TaskStep
}

function mountField(named: readonly string[], state: TaskStepState = 'OPEN') {
  const shown = step(named, state)
  useConsoleStore().steps = [shown]
  return mount(StepPrinciplesField, { props: { step: shown, offered }, attachTo: document.body })
}

type Field = ReturnType<typeof mountField>

function chips(wrapper: Field): string[] {
  return wrapper.findAll('[data-testid="principle-chip"]').map((chip) => chip.text().replace(/\s+/g, ' '))
}

enableAutoUnmount(afterEach)

describe('the languages and frameworks of a step', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(patchStep).mockReset().mockImplementation(async (_, patch) => step(patch.principles ?? []))
  })

  it('offers what the project follows, each language before its frameworks, without General or the own ones', () => {
    expect(offered.map((option) => [option.value, option.nested])).toEqual([
      ['Rust', false],
      ['Rust/Axum', true],
      ['TypeScript/Vue', false]
    ])
  })

  it('shows the named ones as chips on an open step, with a key to add more', () => {
    const wrapper = mountField(['Rust', 'Rust/Axum'])

    expect(chips(wrapper)).toEqual(['Rust', 'Rust / Axum'])
    expect(wrapper.get('[data-testid="principle-add"]').text()).toBe('Add')
  })

  it('says the session chooses when an open step names nothing', () => {
    const wrapper = mountField([])

    expect(wrapper.text()).toContain('None named. The session reads the step and chooses.')
    expect(wrapper.get('[data-testid="principle-add"]').text()).toBe('Add a language or framework')
  })

  it('adds a name from the list, in the order offered', async () => {
    const wrapper = mountField(['Rust/Axum'])
    await wrapper.get('[data-testid="principle-add"]').trigger('click')

    await wrapper.findAll('[data-testid="principle-option"] input')[0]!.trigger('change')
    await flushPromises()

    expect(patchStep).toHaveBeenCalledWith('s1', { principles: ['Rust', 'Rust/Axum'] })
  })

  it('removes a name with its cross', async () => {
    const wrapper = mountField(['Rust', 'Rust/Axum'])

    await wrapper.get('[aria-label="Remove Rust"]').trigger('click')
    await flushPromises()

    expect(patchStep).toHaveBeenCalledWith('s1', { principles: ['Rust/Axum'] })
  })

  it('closes the list on Escape and gives the focus back', async () => {
    const wrapper = mountField([])
    await wrapper.get('[data-testid="principle-add"]').trigger('click')

    await wrapper.get('[data-testid="principle-picker"]').trigger('keydown', { key: 'Escape' })

    expect(wrapper.find('[data-testid="principle-picker"]').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('[data-testid="principle-add"]').element)
  })

  it('is fixed while the step runs', () => {
    const wrapper = mountField(['Rust'], 'RUNNING')

    expect(chips(wrapper)).toEqual(['Rust'])
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.text()).toContain('Fixed while the step runs.')
  })

  it('says none were named on a finished step that named nothing', () => {
    const wrapper = mountField([], 'DONE')

    expect(wrapper.text()).toContain('None were named.')
    expect(wrapper.find('button').exists()).toBe(false)
  })
})
