import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TalkConversation from '@/features/talk/components/TalkConversation.vue'
import type { SpokenPlace } from '@/features/talk/lib/spoken-lines'
import type { TalkEntry } from '@/features/talk/lib/talk-entries'
import { MarkdownStub } from '../chat/support'
import { installStorage } from '../../support/memoryStorage'
import type { ProjectId } from '@/model/branded'

const HEADING = { kind: 'task', title: 'Improve the wrapup', about: 'RV-340', owner: 'RV-340', project: null } as const
const VIEW = { top: 100, bottom: 500, height: 400 }
const CONTENT_HEIGHT = 2_000

const answer = (text: string): TalkEntry => ({ kind: 'answer', key: 'a', text, complete: true })
const next: TalkEntry = { kind: 'typed', key: '2', text: 'And then?' }

function reading(...shown: string[]): SpokenPlace {
  return { kind: 'sentence', answer: 'a', shown }
}

describe('the conversation of a talk', () => {
  let conversation: VueWrapper
  let sentenceTop: number
  let scrolledTo: ScrollToOptions[]
  let highlights: Map<string, { readonly ranges: readonly Range[] }>

  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    sentenceTop = 200
    scrolledTo = []
    highlights = new Map()
    vi.stubGlobal('CSS', { highlights })
    vi.stubGlobal(
      'Highlight',
      class {
        readonly ranges: readonly Range[]
        constructor(...ranges: Range[]) {
          this.ranges = ranges
        }
      }
    )
    Range.prototype.getBoundingClientRect = () => ({ top: sentenceTop, bottom: sentenceTop + 20, height: 20 }) as DOMRect
  })

  afterEach(() => {
    conversation.unmount()
    vi.unstubAllGlobals()
  })

  async function show(entries: readonly TalkEntry[], spoken: SpokenPlace | null = null): Promise<HTMLElement> {
    conversation = mount(TalkConversation, {
      attachTo: document.body,
      props: { heading: HEADING, projectId: 'p-1' as ProjectId, entries, provider: 'CLAUDE', status: 'working', stopping: false, spoken },
      global: { stubs: { AppMarkdownEditor: MarkdownStub, RouterLink: true } }
    })
    const element = conversation.get<HTMLElement>('[data-testid=talk-conversation]').element
    Object.defineProperties(element, {
      scrollHeight: { value: CONTENT_HEIGHT },
      clientHeight: { value: VIEW.height },
      clientWidth: { value: 300 }
    })
    element.getBoundingClientRect = () => VIEW as DOMRect
    element.scrollTo = ((to: ScrollToOptions) => scrolledTo.push(to)) as typeof element.scrollTo
    await vi.dynamicImportSettled()
    await flushPromises()
    return element
  }

  async function change(props: { entries?: readonly TalkEntry[]; spoken?: SpokenPlace | null; status?: string }): Promise<void> {
    await conversation.setProps(props)
    await flushPromises()
  }

  function litText(): string | undefined {
    return highlights.get('talk-spoken')?.ranges.map(String).join('|')
  }

  it('lights the sentence being read, and finds it again when the answer is drawn anew', async () => {
    await show([answer('It runs. It is')])
    await change({ spoken: reading('It runs.', 'It is done.') })
    expect(litText()).toBeUndefined()

    await change({ entries: [answer('It runs. It is done. Next.')] })
    await vi.waitFor(() => expect(litText()).toBe('It is done.'))

    await change({ spoken: reading('It runs.', 'It is done.', 'Next.') })
    expect(litText()).toBe('Next.')
  })

  it('puts the light out when the voice ends and when the panel folds', async () => {
    await show([answer('It runs.')])
    await change({ spoken: reading('It runs.') })
    expect(litText()).toBe('It runs.')
    await change({ spoken: null })
    expect(litText()).toBeUndefined()

    await change({ spoken: reading('It runs.') })
    conversation.unmount()

    expect(highlights.size).toBe(0)
  })

  it('lights nothing where the browser cannot, and still keeps the sentence in view', async () => {
    vi.stubGlobal('CSS', {})
    vi.stubGlobal('Highlight', undefined)
    await show([answer('It runs.')])
    sentenceTop = -40

    await change({ spoken: reading('It runs.') })

    expect(scrolledTo).toHaveLength(1)
  })

  it('brings a sentence that is out of view near the top, and leaves the view alone for one that is in it', async () => {
    const element = await show([answer('It runs. It is done.')])
    element.scrollTop = 1_000
    await change({ spoken: reading('It runs.') })
    expect(scrolledTo).toEqual([])

    sentenceTop = 700
    await change({ spoken: reading('It runs.', 'It is done.') })

    expect(scrolledTo).toEqual([{ top: 1_000 + 700 - VIEW.top - 80, behavior: 'smooth' }])
  })

  it('goes straight to the sentence when it opens on a voice that is reading', async () => {
    sentenceTop = -40
    await show([answer('It runs.')], reading('It runs.'))

    expect(scrolledTo.map(({ behavior }) => behavior)).toEqual(['instant'])
  })

  it('does not follow the end while the voice reads, nor after it, until the next message', async () => {
    const element = await show([answer('It runs.')])
    await change({ entries: [answer('It runs. It is')] })
    expect(element.scrollTop).toBe(CONTENT_HEIGHT)

    element.scrollTop = 0
    await change({ spoken: reading('It runs.') })
    await conversation.get('[data-testid=talk-conversation]').trigger('scroll')
    await change({ entries: [answer('It runs. It is done.')] })
    await change({ spoken: null })
    await change({ entries: [answer('It runs. It is done.\n\n---\n\nSee below.')] })
    expect(element.scrollTop).toBe(0)

    await change({ entries: [answer('It runs. It is done.'), next] })
    expect(element.scrollTop).toBe(CONTENT_HEIGHT)
  })

  it.each<[string, (element: HTMLElement) => unknown]>([
    ['the wheel', (element) => element.dispatchEvent(new WheelEvent('wheel', { deltaY: -40 }))],
    ['a finger', (element) => element.dispatchEvent(new Event('touchmove'))],
    ['the scrollbar', (element) => element.dispatchEvent(Object.assign(new Event('pointerdown'), { offsetX: 305 }))],
    ['a key', (element) => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }))]
  ])('leaves the view to the person who scrolls with %s, until the voice ends', async (_with, scroll) => {
    const element = await show([answer('One. Two. Three.')])
    await change({ spoken: reading('One.') })
    sentenceTop = 700

    scroll(element)
    await change({ spoken: reading('One.', 'Two.') })
    expect(scrolledTo).toEqual([])

    await change({ spoken: null })
    await change({ spoken: reading('One.', 'Two.', 'Three.') })
    expect(scrolledTo).toHaveLength(1)
  })

  it.each<[string, (element: HTMLElement) => unknown]>([
    ['a click on the text', (element) => element.dispatchEvent(Object.assign(new Event('pointerdown'), { offsetX: 20 }))],
    ['a key pressed on the page', () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))]
  ])('is not let go by %s', async (_what, act) => {
    const element = await show([answer('One. Two.')])
    await change({ spoken: reading('One.') })
    sentenceTop = 700

    act(element)
    await change({ spoken: reading('One.', 'Two.') })

    expect(scrolledTo).toHaveLength(1)
  })

  it('does not take the view from a person who was already reading further up', async () => {
    const element = await show([answer('One. Two.')])
    element.scrollTop = 0
    await conversation.get('[data-testid=talk-conversation]').trigger('scroll')
    sentenceTop = 700

    await change({ spoken: reading('One.') })

    expect(scrolledTo).toEqual([])
  })

  it('goes to a request when it is announced, and stays there until it is answered', async () => {
    const element = await show([answer('One. Two. Three.')])
    await change({ spoken: reading('One.') })
    element.scrollTop = 0
    await change({ status: 'waiting' })
    expect(element.scrollTop).toBe(0)

    await change({ spoken: { kind: 'request' } })
    expect(element.scrollTop).toBe(CONTENT_HEIGHT)
    sentenceTop = -40
    await change({ spoken: reading('One.', 'Two.') })
    expect(scrolledTo).toEqual([])

    await change({ status: 'working' })
    expect(scrolledTo.length).toBeGreaterThan(0)
  })
})
