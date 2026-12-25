import { beforeEach, describe, expect, it } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrincipleStartPanel from '@/features/principles/components/PrincipleStartPanel.vue'
import { OWN_PLACE } from '@/features/principles/lib/principle-discussion'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { useConsoleStore } from '@/stores/console.store'
import type { DiscussionPreset } from '@/features/principles/composables/usePrincipleDiscussion'
import { chatSession } from '../chat/support'
import { orion, projectWith, vega } from './discussion-fixtures'
import { ERRORS_ID, ORION_ID, TAURI_ID, VEGA_ID, library, topics } from './principle-fixtures'

const nowhere: DiscussionPreset = { setId: null, topicId: null }

function render(preset: DiscussionPreset = nowhere, idea = '') {
  const wrapper = mount(PrincipleStartPanel, {
    props: { preset, idea, backLabel: 'All principles', launching: false, primary: true, 'onUpdate:idea': (next: string) => wrapper.setProps({ idea: next }) },
    global: { stubs: { RouterLink: RouterLinkStub } }
  })
  return wrapper
}

type Panel = ReturnType<typeof render>
const chosen = (panel: Panel, testid: string): string => panel.get<HTMLSelectElement>(`[data-testid="${testid}"] select`).element.value
const startKey = (panel: Panel) => panel.get('[data-testid="principle-start-key"]')

describe('starting a principle discussion', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const store = usePrincipleLibraryStore()
    store.sets = library
    store.topics = topics
    useConsoleStore().projects = [orion, vega]
  })

  it('needs an idea, and nothing else', async () => {
    const panel = render()
    expect(startKey(panel).attributes('disabled')).toBeDefined()

    await panel.get('[data-testid="principle-idea"]').setValue('   ')
    expect(startKey(panel).attributes('disabled')).toBeDefined()

    await panel.get('[data-testid="principle-idea"]').setValue('Keep handlers thin')
    await panel.get('form').trigger('submit')

    expect(panel.emitted('start')).toEqual([[{ projectId: VEGA_ID, idea: 'Keep handlers thin', place: null, topicId: null }]])
  })

  it('takes the place and the topic from the square it was opened on', async () => {
    const panel = render({ setId: TAURI_ID, topicId: ERRORS_ID }, 'Keep handlers thin')

    expect(chosen(panel, 'principle-place')).toBe(TAURI_ID)
    expect(chosen(panel, 'principle-topic')).toBe(ERRORS_ID)
    expect(panel.text()).toContain('Taken from the square you chose.')

    await panel.get('[data-testid="principle-place"] select').setValue(OWN_PLACE)
    expect(panel.text()).not.toContain('Taken from the square you chose.')
    await panel.get('form').trigger('submit')
    expect(panel.emitted('start')?.[0]).toEqual([expect.objectContaining({ place: OWN_PLACE, topicId: ERRORS_ID })])
  })

  it('offers a project without a folder as one that cannot be chosen, and says why', () => {
    const options = render().get('[data-testid="principle-project"]').findAll('option')

    expect(options.map((option) => [option.text(), option.attributes('disabled') !== undefined])).toEqual([
      ['Vega', false],
      ['Orion (no folder set)', true]
    ])
  })

  it('says what is already open in the project it would read', () => {
    useTerminalStore().upsert(chatSession({ projectId: VEGA_ID, taskId: null, mode: 'HARVEST' }))

    expect(render().get('[data-testid="principle-project-taken"]').text()).toContain('Claude Code is open here')
  })

  it('explains itself when no project has a folder, and leads to writing by hand', async () => {
    useConsoleStore().projects = [projectWith(ORION_ID, 'Orion', null)]
    const panel = render(nowhere, 'Keep handlers thin')

    expect(panel.get('[data-testid="principle-no-folder"]').attributes('role')).toBe('alert')
    expect(startKey(panel).attributes('disabled')).toBeDefined()
    expect(panel.getComponent(RouterLinkStub).props('to')).toBe(`/projects/${ORION_ID}/settings`)
    await panel.get('[data-testid="principle-by-hand"]').trigger('click')
    expect(panel.emitted('write')).toHaveLength(1)
  })

  it('refuses an idea made too long by the words a project’s own principle adds', async () => {
    const panel = render(nowhere, 'a'.repeat(2000))
    expect(startKey(panel).attributes('disabled')).toBeUndefined()

    await panel.get('[data-testid="principle-place"] select').setValue(OWN_PLACE)

    expect(startKey(panel).attributes('disabled')).toBeDefined()
    expect(panel.get('[role="alert"]').text()).toContain('1977')
  })
})
