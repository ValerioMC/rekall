import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { nextTick } from 'vue'
import { usePointing, type Pointing } from '@/features/talk/composables/usePointing'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { ON_TASK } from './support'

const Blank = { template: '<div />' }

let router: Router
let wrapper: VueWrapper
let pointing: Pointing
let accept: HTMLButtonElement
let panel: HTMLElement
const onPage = vi.fn()

function press(element: Element): void {
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }))
  }
}

function picks(): (string | undefined)[] {
  return useTalkStore().draft.map(({ pointed }) => pointed?.label)
}

describe('pointing at something on the page', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    useTalkStore().open(ON_TASK)
    onPage.mockReset()
    document.body.innerHTML = '<main><button>Accept</button></main><aside><button>Send</button></aside>'
    accept = document.querySelector('main button')!
    panel = document.querySelector('aside')!
    ;['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((type) => document.addEventListener(type, onPage))
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/review', name: 'review', component: Blank },
        { path: '/projects', name: 'projects', component: Blank }
      ]
    })
    await router.push('/review')
    wrapper = mount(
      {
        setup() {
          pointing = usePointing(() => panel)
          return () => null
        }
      },
      { global: { plugins: [router] } }
    )
    pointing.start()
  })

  afterEach(() => {
    wrapper.unmount()
    ;['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((type) => document.removeEventListener(type, onPage))
    document.body.innerHTML = ''
  })

  it('attaches what was clicked and keeps the whole press from the page, then lets the next one through', () => {
    press(accept)

    expect(picks()).toEqual(['Accept'])
    expect(onPage).not.toHaveBeenCalled()
    expect(pointing.isPointing.value).toBe(false)

    press(accept)
    expect(onPage).toHaveBeenCalledTimes(5)
    expect(picks()).toEqual(['Accept'])
  })

  it('picks a disabled control, which never gets a click', () => {
    accept.disabled = true

    accept.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, cancelable: true }))

    expect(picks()).toEqual(['Accept'])
  })

  it('cancels on Escape and keeps the key from a dialog', () => {
    const dialog = vi.fn()
    window.addEventListener('keydown', dialog, true)

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

    window.removeEventListener('keydown', dialog, true)
    expect(pointing.isPointing.value).toBe(false)
    expect(dialog).not.toHaveBeenCalled()
    expect(picks()).toEqual([])
  })

  it('leaves a click in the panel alone', () => {
    press(panel.querySelector('button')!)

    expect(onPage).toHaveBeenCalledTimes(5)
    expect(pointing.isPointing.value).toBe(true)
    expect(picks()).toEqual([])
  })

  it('ends when the person moves to another screen or folds the panel', async () => {
    await router.push('/projects')
    expect(pointing.isPointing.value).toBe(false)

    pointing.start()
    useTalkStore().fold()
    await nextTick()
    expect(pointing.isPointing.value).toBe(false)
  })
})
