import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import WalkthroughStepNotes from '@/features/diagram/components/walkthrough/WalkthroughStepNotes.vue'
import { WalkthroughNoteSchema } from '@/features/diagram/api/schemas/walkthrough-note.schema'
import { provideStepNotes } from '@/features/diagram/composables/useStepNotes'
import { callTreeOf } from '@/features/diagram/lib/call-tree'
import { notesAtBeat, stepOf, strandedNotes } from '@/features/diagram/lib/walkthrough/step-notes'
import { walkthroughBeats, type WalkthroughBeat } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import { useWalkthroughNoteStore } from '@/features/diagram/store/walkthrough-note.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { REPORT, VEGA, summary } from './diagram.fixtures'
import type { SequenceScene } from '@/features/diagram/lib/scene/sequence-scene'
import type { Diagram } from '@/features/diagram/model/diagram'
import type { WalkthroughNote } from '@/features/diagram/model/walkthrough-note'
import type { DiagramId, WalkthroughNoteId } from '@/model/branded'

const api = {
  fetchWalkthroughNotes: vi.fn(),
  addWalkthroughNote: vi.fn(),
  editWalkthroughNote: vi.fn(),
  removeWalkthroughNote: vi.fn()
}

vi.mock('@/features/diagram/api/walkthrough-notes.api', () => ({
  fetchWalkthroughNotes: (...a: unknown[]) => api.fetchWalkthroughNotes(...a),
  addWalkthroughNote: (...a: unknown[]) => api.addWalkthroughNote(...a),
  editWalkthroughNote: (...a: unknown[]) => api.editWalkthroughNote(...a),
  removeWalkthroughNote: (...a: unknown[]) => api.removeWalkthroughNote(...a)
}))

vi.mock('@/common/stream/consoleEventStream', () => ({ subscribeToFrame: () => () => {} }))

const SCENE: SequenceScene = {
  participants: [
    { id: 'U', label: 'Browser', isActor: true },
    { id: 'S', label: 'TimelineService', isActor: false }
  ],
  boxes: [],
  autonumber: false,
  steps: [
    { type: 'message', number: 1, from: 'U', to: 'S', text: 'query(period)', line: 'solid', head: 'arrow' },
    { type: 'message', number: 2, from: 'S', to: 'U', text: 'rows', line: 'dashed', head: 'arrow' },
    { type: 'message', number: 3, from: 'U', to: 'S', text: 'export()', line: 'solid', head: 'arrow' }
  ]
}
const BEATS = walkthroughBeats(SCENE, callTreeOf(SCENE), { external: [], loops: {}, messages: {} })
const DIAGRAM: Diagram = { ...summary('d1', VEGA, null), scenario: null, explanation: null, sheets: [] }

function note(id: string, sheet: number, message: string, author: WalkthroughNote['author'] = 'PERSON', question: string | null = null): WalkthroughNote {
  return { id: id as WalkthroughNoteId, diagramId: 'd1' as DiagramId, sheet, message, author, question, body: `Body of ${id}.`, createdAt: '2026-12-14T09:00:00Z', updatedAt: '2026-12-14T09:00:00Z' }
}

function beatAt(key: string): WalkthroughBeat {
  return BEATS.find((beat) => beat.key === key)!
}

describe('notes on walkthrough steps', () => {
  it('names a step as #n on the first sheet and s#n on the others', () => {
    expect(stepOf(0, '#3')).toBe('#3')
    expect(stepOf(2, '#3')).toBe('2#3')
  })

  it('places a note on its step, a note on a folded reply on the call it answers', () => {
    const notes = [note('a', 0, '#1'), note('b', 0, '#2'), note('c', 1, '#1'), note('d', 0, '#3')]

    expect(notesAtBeat(notes, 0, beatAt('#1')).map((each) => each.id)).toEqual(['a', 'b'])
    expect(notesAtBeat(notes, 0, beatAt('#3')).map((each) => each.id)).toEqual(['d'])
  })

  it('keeps apart the notes on steps no longer drawn, and on the first sheet those of a sheet gone', () => {
    const notes = [note('kept', 0, '#1'), note('gone', 0, '#9'), note('lost-sheet', 4, '#1'), note('other', 1, '#7')]

    expect(strandedNotes(notes, 0, BEATS, 2).map((each) => each.id)).toEqual(['gone', 'lost-sheet'])
    expect(strandedNotes(notes, 1, [], 2).map((each) => each.id)).toEqual(['other'])
  })

  it('reads a note from the wire with its question optional', () => {
    const read = WalkthroughNoteSchema.parse({ id: 'n1', diagramId: 'd1', sheet: 0, message: '#1', author: 'PERSON', body: 'x', createdAt: 't', updatedAt: 't' })

    expect(read.question).toBeNull()
  })
})

describe('the walkthrough note store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    Object.values(api).forEach((mock) => mock.mockReset())
  })

  it('asks on the diagram\'s task with the step and the question, and waits for the answer', async () => {
    const terminals = useTerminalStore()
    terminals.openForTask = vi.fn().mockResolvedValue({})
    const store = useWalkthroughNoteStore()

    await store.ask({ ...DIAGRAM, taskId: REPORT }, '1#3', 'Why here?')

    expect(terminals.openForTask).toHaveBeenCalledWith(REPORT, expect.objectContaining({ mode: 'ASK_STEP', diagramId: 'd1', walkthroughStep: '1#3', request: 'Why here?' }))
    expect(store.askedOn('d1' as DiagramId)).toEqual([{ step: '1#3', question: 'Why here?' }])

    api.fetchWalkthroughNotes.mockResolvedValue([note('answer', 1, '#3', 'SESSION', 'Why here?')])
    await store.load('d1' as DiagramId)

    expect(store.askedOn('d1' as DiagramId)).toEqual([])
  })

  it('asks on the project when the diagram has no task', async () => {
    const terminals = useTerminalStore()
    terminals.openForProject = vi.fn().mockResolvedValue({})

    await useWalkthroughNoteStore().ask(DIAGRAM, '#1', 'Why?')

    expect(terminals.openForProject).toHaveBeenCalledWith(VEGA, expect.objectContaining({ mode: 'ASK_STEP' }))
  })

  it('pins, edits and removes a note in the list it keeps', async () => {
    const store = useWalkthroughNoteStore()
    api.addWalkthroughNote.mockResolvedValue(note('n1', 0, '#1'))
    api.editWalkthroughNote.mockResolvedValue({ ...note('n1', 0, '#1'), body: 'Edited.' })

    await store.pin('d1' as DiagramId, '#1', 'Body of n1.')
    await store.edit(note('n1', 0, '#1'), 'Edited.')
    expect(store.notesOf('d1' as DiagramId).map((each) => each.body)).toEqual(['Edited.'])

    await store.remove(note('n1', 0, '#1'))
    expect(api.addWalkthroughNote).toHaveBeenCalledWith('d1', '#1', 'Body of n1.')
    expect(store.notesOf('d1' as DiagramId)).toEqual([])
  })

  it('reads notes again on a stream event only for a diagram already read', async () => {
    api.fetchWalkthroughNotes.mockResolvedValue([])
    const store = useWalkthroughNoteStore()

    await store.refresh('d1' as DiagramId)
    expect(api.fetchWalkthroughNotes).not.toHaveBeenCalled()

    await store.load('d1' as DiagramId)
    await store.refresh('d1' as DiagramId)
    expect(api.fetchWalkthroughNotes).toHaveBeenCalledTimes(2)
  })
})

describe('the notes of the step being read', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    Object.values(api).forEach((mock) => mock.mockReset())
  })

  async function mountOn(beat: WalkthroughBeat, notes: WalkthroughNote[]) {
    api.fetchWalkthroughNotes.mockResolvedValue(notes)
    const Host = defineComponent({
      setup() {
        provideStepNotes(() => DIAGRAM, () => 0)
        return () => h(WalkthroughStepNotes, { beat })
      }
    })
    const wrapper = mount(Host)
    await flushPromises()
    return wrapper
  }

  it('shows a person\'s note and a session\'s answer under its question, and only the note is editable', async () => {
    const wrapper = await mountOn(beatAt('#1'), [note('mine', 0, '#1'), note('answer', 0, '#1', 'SESSION', 'Why page by offset?')])

    const cards = wrapper.findAll('[data-testid="walkthrough-note"]')
    expect(cards).toHaveLength(2)
    expect(cards[0]!.text()).toContain('Your note')
    expect(cards[0]!.find('[data-testid="note-edit"]').exists()).toBe(true)
    expect(cards[1]!.text()).toContain('Session answer')
    expect(cards[1]!.find('[data-testid="note-question"]').text()).toBe('Why page by offset?')
    expect(cards[1]!.find('[data-testid="note-edit"]').exists()).toBe(false)
  })

  it('asks a question about the step and shows it waiting', async () => {
    const terminals = useTerminalStore()
    terminals.openForProject = vi.fn().mockResolvedValue({})
    const wrapper = await mountOn(beatAt('#3'), [])

    await wrapper.find('[data-testid="step-ask"]').trigger('click')
    await wrapper.find('textarea').setValue('  Why export here?  ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(terminals.openForProject).toHaveBeenCalledWith(VEGA, expect.objectContaining({ walkthroughStep: '#3', request: 'Why export here?' }))
    expect(wrapper.find('[data-testid="step-compose"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="step-asking"]').text()).toContain('Why export here?')
  })

  it('pins a note, and refuses to send one past its limit', async () => {
    api.addWalkthroughNote.mockResolvedValue(note('new', 0, '#1'))
    const wrapper = await mountOn(beatAt('#1'), [])

    await wrapper.find('[data-testid="step-pin"]').trigger('click')
    await wrapper.find('textarea').setValue('x'.repeat(2001))
    await nextTick()
    expect(wrapper.find('[data-testid="step-compose-send"]').attributes('disabled')).toBeDefined()

    await wrapper.find('textarea').setValue('Check the receipt total.')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(api.addWalkthroughNote).toHaveBeenCalledWith('d1', '#1', 'Check the receipt total.')
    expect(wrapper.findAll('[data-testid="walkthrough-note"]')).toHaveLength(1)
  })

  it('removes a note only after the second click', async () => {
    api.removeWalkthroughNote.mockResolvedValue(undefined)
    const wrapper = await mountOn(beatAt('#1'), [note('mine', 0, '#1')])

    await wrapper.find('[data-testid="note-remove"]').trigger('click')
    expect(api.removeWalkthroughNote).not.toHaveBeenCalled()
    await wrapper.find('[data-testid="note-remove-confirm"]').trigger('click')
    await flushPromises()

    expect(api.removeWalkthroughNote).toHaveBeenCalledWith('d1', 'mine')
    expect(wrapper.find('[data-testid="walkthrough-note"]').exists()).toBe(false)
  })
})
