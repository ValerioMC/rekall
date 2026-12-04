import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import DialogCloseKey from '@/components/ui/DialogCloseKey.vue'

describe('DialogCloseKey', () => {
  it('is a button named Close that emits click', async () => {
    const wrapper = mount(DialogCloseKey)

    await wrapper.get('button[aria-label="Close"]').trigger('click')

    expect(wrapper.emitted('click')).toHaveLength(1)
  })

  it('takes another name when the dialog says what it closes', () => {
    const wrapper = mount(DialogCloseKey, { props: { label: 'Close queue configuration' } })

    expect(wrapper.get('button').attributes('aria-label')).toBe('Close queue configuration')
  })

  it('cannot be pressed while the dialog must finish first', async () => {
    const wrapper = mount(DialogCloseKey, { props: { disabled: true } })

    await wrapper.get('button').trigger('click')

    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
    expect(wrapper.emitted('click')).toBeUndefined()
  })

  it('hands focus to its button', () => {
    const wrapper = mount(DialogCloseKey, { attachTo: document.body })

    ;(wrapper.vm as unknown as { focus: () => void }).focus()

    expect(document.activeElement).toBe(wrapper.get('button').element)
    wrapper.unmount()
  })
})
