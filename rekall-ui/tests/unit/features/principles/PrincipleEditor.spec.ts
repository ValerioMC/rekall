import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import PrincipleEditor from '@/features/principles/components/PrincipleEditor.vue'
import PrincipleReader from '@/features/principles/components/PrincipleReader.vue'
import { placeGroups } from '@/features/principles/lib/places'
import { languagesOf } from '@/features/principles/lib/principle-library'
import { ERRORS_ID, GENERAL_ID, MODULES_ID, RUST_ID, SQL_ID, TAURI_ID, library, topics } from './principle-fixtures'

vi.mock('@/components/ui/AsyncMarkdownEditor', () => ({
  AsyncMarkdownEditor: defineComponent({
    props: { modelValue: { type: String, default: '' } },
    emits: ['update:modelValue'],
    setup(props, { emit }) {
      return () =>
        h('textarea', {
          'data-testid': 'md-write',
          value: props.modelValue,
          onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLTextAreaElement).value)
        })
    }
  })
}))

const places = placeGroups(languagesOf(library))
const blank = { title: '', bodyMarkdown: '', setId: null, topicId: null }

function editor(initial = {}) {
  return mount(PrincipleEditor, {
    props: { creating: true, initial: { ...blank, ...initial }, places, topics }
  })
}

describe('PrincipleEditor', () => {
  it('asks for a topic before it saves', async () => {
    const wrapper = editor({ setId: RUST_ID })

    await wrapper.get('[data-testid="principle-title-input"]').setValue('Surface errors')
    expect(wrapper.get('[data-testid="principle-save"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="principle-unplaced"]').exists()).toBe(true)

    await wrapper.get(`[data-testid="place-${TAURI_ID}-${ERRORS_ID}"]`).trigger('change')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('save')?.[0]?.[0]).toMatchObject({ setId: TAURI_ID, topicId: ERRORS_ID })
  })

  it('offers General first when no place is chosen', () => {
    const wrapper = editor()

    expect(wrapper.find(`[data-testid="place-${GENERAL_ID}-${MODULES_ID}"]`).exists()).toBe(true)
  })

  it('says what each square already holds and offers the other languages', async () => {
    const wrapper = editor({ setId: RUST_ID })
    const square = () => wrapper.get(`[data-testid="place-${RUST_ID}-${MODULES_ID}"]`).element.parentElement

    expect(square()?.textContent).toContain('1 here')

    await wrapper.get('[data-testid="place-language"] select').setValue(SQL_ID)

    expect(wrapper.find(`[data-testid="place-${SQL_ID}-${MODULES_ID}"]`).exists()).toBe(true)
  })

  it('counts the text and says when it holds something unsaved', async () => {
    const wrapper = editor({ setId: RUST_ID, topicId: MODULES_ID })

    await wrapper.get('[data-testid="md-write"]').setValue('Cut by domain.')

    expect(wrapper.get('[data-testid="principle-char-count"]').text()).toBe('14 of 20,000 characters')
    expect(wrapper.emitted('dirty')?.at(-1)).toEqual([true])
  })

  it('reads a principle with its place and topic', () => {
    const wrapper = mount(PrincipleReader, {
      props: { title: 'Return errors', bodyMarkdown: 'abc', updatedAt: '2026-12-23T10:00:00Z', tags: ['Rust', 'Errors'] }
    })

    expect(wrapper.findAll('[data-testid="principle-tag"]').map((tag) => tag.text())).toEqual(['Rust', 'Errors'])
    expect(wrapper.text()).toContain('3 characters, edited')
  })
})
