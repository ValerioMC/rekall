import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import hljs from 'highlight.js/lib/common'
import AppMarkdownEditor from '@/components/ui/AppMarkdownEditor.vue'

vi.mock('@/features/diagram/components/static/show-static-diagram', () => ({ showStaticDiagram: vi.fn() }))

/**
 * md-editor-v3 fetches highlight.js from unpkg unless it is handed a local instance, and it
 * does so lazily, on the first fenced block rather than on mount. That makes the regression
 * invisible in development on a working connection and total on a train, so the assertion is
 * on the injection itself: the library tags what it appends with a known id.
 */
const HLJS_SCRIPT_ID = 'md-editor-hljs'
const HLJS_STYLE_ID = 'md-editor-hlCss'

const WITH_CODE = '# Contesto\n\n```java\nrecord Task(String name) {}\n```\n'

describe('AppMarkdownEditor', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('renders markdown as html when read only', async () => {
    const wrapper = mount(AppMarkdownEditor, {
      props: { modelValue: '# Contesto\n\nUsa `kubectl` qui.', readonly: true }
    })
    await flushPromises()
    await nextTick()

    expect(wrapper.html()).toContain('Contesto')
    expect(wrapper.find('h1').exists()).toBe(true)
    expect(wrapper.find('code').exists()).toBe(true)
  })

  it('offers the page width menu on a pane-sized page', async () => {
    const wrapper = mount(AppMarkdownEditor, { props: { modelValue: 'Una riga.', readonly: true } })
    await flushPromises()

    expect(wrapper.find('[data-testid="task-width"]').exists()).toBe(true)
    expect(wrapper.classes()).not.toContain('rekall-md--compact')
  })

  it('offers no width menu where the pane has its own, and keeps the search', async () => {
    const wrapper = mount(AppMarkdownEditor, {
      props: { modelValue: 'Una riga.', readonly: true, readSettings: false }
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="task-width"]').exists()).toBe(false)
    expect(wrapper.find('.rekall-read-controls').exists()).toBe(true)
  })

  it('drops the reading controls and the column width when compact, inside a card', async () => {
    const wrapper = mount(AppMarkdownEditor, {
      props: { modelValue: 'Una riga.', readonly: true, compact: true }
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="task-width"]').exists()).toBe(false)
    expect(wrapper.classes()).toContain('rekall-md--compact')
    expect(wrapper.attributes('style') ?? '').not.toContain('--rk-read-width')
  })

  it('renders a table, which the previous hand-written renderer could not', async () => {
    const wrapper = mount(AppMarkdownEditor, {
      props: { modelValue: '| Step | Esito |\n|------|-------|\n| 1 | ok |', readonly: true }
    })
    await flushPromises()
    await nextTick()

    expect(wrapper.find('table').exists()).toBe(true)
    expect(wrapper.findAll('td').length).toBe(2)
  })

  it('frames a read table so it scrolls, and keeps its short columns on one line', async () => {
    const wrapper = mount(AppMarkdownEditor, {
      props: { modelValue: '| Step | Esito |\n|------|-------|\n| 1 | the run passed every check it was given |', readonly: true }
    })
    await flushPromises()
    await nextTick()

    expect(wrapper.find('.rk-table-frame > table').exists()).toBe(true)
    expect(wrapper.findAll('td').map((cell) => cell.classes().includes('rk-short-cell'))).toEqual([true, false])
  })

  it('highlights code without reaching for a cdn', async () => {
    const wrapper = mount(AppMarkdownEditor, {
      props: { modelValue: WITH_CODE, readonly: true }
    })
    await flushPromises()
    await nextTick()

    expect(document.getElementById(HLJS_SCRIPT_ID)).toBeNull()
    expect(document.getElementById(HLJS_STYLE_ID)).toBeNull()

    const external = [...document.querySelectorAll('script[src], link[href]')].map(
      (node) => node.getAttribute('src') ?? node.getAttribute('href') ?? ''
    )
    expect(external.filter((url) => /^https?:/.test(url))).toEqual([])

    // The local instance is in use rather than merely present: hljs marks up what it parses.
    expect(wrapper.find('.hljs-keyword, .hljs-string, .hljs-title, .hljs-type').exists()).toBe(true)
  })

  it('highlights a writing pane only through the visible live preview', async () => {
    const highlight = vi.spyOn(hljs, 'highlight')
    try {
      const wrapper = mount(AppMarkdownEditor, { props: { modelValue: WITH_CODE } })
      await flushPromises()

      expect(wrapper.find('.cm-rk-codeblock .hljs-keyword, .cm-rk-codeblock .hljs-title').exists()).toBe(true)
      expect(highlight.mock.calls.filter(([source]) => source.includes('record Task'))).toHaveLength(1)
      wrapper.unmount()
    } finally {
      highlight.mockRestore()
    }
  })

  it('turns a mermaid fence into a frame for the console drawing without reaching for a cdn', async () => {
    const wrapper = mount(AppMarkdownEditor, {
      props: { modelValue: '```mermaid\ngraph TD\n  A --> B\n```', readonly: true }
    })
    await flushPromises()
    await nextTick()

    expect(wrapper.find('.rk-mermaid-fence').exists()).toBe(true)
    expect(wrapper.find('pre code').exists()).toBe(false)
    expect(document.getElementById('md-editor-mermaid')).toBeNull()
    expect(document.getElementById('md-editor-mermaid-m')).toBeNull()
  })

  it('offers the formatting toolbar over an editable surface', async () => {
    const wrapper = mount(AppMarkdownEditor, { props: { modelValue: '# prima' } })
    await flushPromises()

    const buttons = wrapper.findAll('.md-editor-toolbar-item').map((item) => item.attributes('title'))
    expect(buttons).toEqual(
      expect.arrayContaining([
        'bold',
        'italic',
        'title',
        'unordered list',
        'ordered list',
        'block-level code',
        'link',
        'table'
      ])
    )
    expect(wrapper.find('.cm-content[contenteditable]').exists()).toBe(true)
  })

  it('offers the page full screen unless the pane already gives the text its room', async () => {
    const fullscreenTitles = async (pageFullscreen: boolean): Promise<string[]> => {
      const wrapper = mount(AppMarkdownEditor, { props: { modelValue: '', pageFullscreen } })
      await flushPromises()
      return wrapper
        .findAll('.md-editor-toolbar-item')
        .map((item) => item.attributes('title') ?? '')
        .filter((title) => title.toLowerCase().includes('fullscreen'))
    }

    expect(await fullscreenTitles(true)).toHaveLength(1)
    expect(await fullscreenTitles(false)).toHaveLength(0)
  })

  it('puts the path picker in the toolbar, next to link', async () => {
    const wrapper = mount(AppMarkdownEditor, { props: { modelValue: '', pathRoot: '/work/app' } })
    await flushPromises()

    const titles = wrapper.findAll('.md-editor-toolbar-item').map((item) => item.attributes('title'))
    expect(titles[titles.indexOf('link') + 1]).toBe('Insert a path  ⌘⇧P')
    const trigger = wrapper.find('[data-testid="path-picker-trigger"]')
    expect(trigger.attributes('data-path-picker-trigger')).toBeDefined()
    expect(trigger.attributes('aria-expanded')).toBe('false')
  })

  it('puts the picture picker where the image key was, only for text with an owner', async () => {
    const withOwner = mount(AppMarkdownEditor, {
      props: { modelValue: '', pictureOwner: { kind: 'TASK', id: 't-1' } }
    })
    const without = mount(AppMarkdownEditor, { props: { modelValue: '' } })
    await flushPromises()

    const titles = (wrapper: typeof withOwner): (string | undefined)[] =>
      wrapper.findAll('.md-editor-toolbar-item').map((item) => item.attributes('title'))
    const place = titles(without).indexOf('image')
    expect(place).toBeGreaterThan(-1)
    expect(titles(withOwner)[place]).toBe('Insert a picture')
    expect(titles(withOwner)).not.toContain('image')
    expect(titles(withOwner)).toHaveLength(titles(without).length)
    expect(without.find('[data-testid="picture-picker-trigger"]').exists()).toBe(false)
  })

  it('writes in one pane, drawn as the page, with no split preview beside it', async () => {
    const wrapper = mount(AppMarkdownEditor, { props: { modelValue: '# Titolo\n\nUn **punto**.' } })
    await flushPromises()

    expect(wrapper.find('.md-editor-preview-wrapper').exists()).toBe(false)
    const titles = wrapper.findAll('.md-editor-toolbar-item').map((item) => item.attributes('title'))
    expect(titles).not.toContain('preview')
    expect(wrapper.find('.cm-content .cm-rk-h1').text()).toBe('Titolo')
    expect(wrapper.find('.cm-content .cm-rk-strong').text()).toBe('punto')
  })

  it('adds a table row from the right-click menu and hands back the new markdown', async () => {
    const wrapper = mount(AppMarkdownEditor, {
      props: { modelValue: '| a | b |\n|---|---|\n| 1 | 2 |' },
      attachTo: document.body
    })
    await flushPromises()

    wrapper
      .find('.cm-rk-table td[data-column="0"]')
      .element.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })
      )
    await nextTick()
    const menu = document.querySelector('[data-testid="table-context-menu"]')
    expect(menu).not.toBeNull()
    const deleteColumn = document.querySelector<HTMLButtonElement>('[data-testid="table-menu-deleteColumn"]')
    expect(deleteColumn?.disabled).toBe(false)

    document.querySelector<HTMLButtonElement>('[data-testid="table-menu-rowBelow"]')?.click()
    await nextTick()

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
      '| a | b |\n| --- | --- |\n| 1 | 2 |\n|  |  |'
    ])
    expect(document.querySelector('[data-testid="table-context-menu"]')).toBeNull()
    wrapper.unmount()
  })

  it('refits a growing editor when its content resizes, as a diagram does once drawn', async () => {
    const observed: Element[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(target: Element): void {
          observed.push(target)
        }
        disconnect(): void {}
      }
    )
    const wrapper = mount(AppMarkdownEditor, { props: { modelValue: 'Testo.', grow: true } })
    await flushPromises()

    expect(observed).toContain(wrapper.find('.cm-content').element)
    wrapper.unmount()
    vi.unstubAllGlobals()
  })

  /**
   * Each of these draws its implementation from unpkg on first click. They are left out of the
   * toolbar rather than merely unused, so that a button cannot put the application in a state
   * it can only leave with a network round trip.
   */
  it('offers no control that would need a library fetched at runtime', async () => {
    const wrapper = mount(AppMarkdownEditor, { props: { modelValue: '# prima' } })
    await flushPromises()

    const buttons = wrapper.findAll('.md-editor-toolbar-item').map((item) => item.attributes('title'))
    expect(buttons).not.toEqual(
      expect.arrayContaining(['fullscreen', 'prettier', 'katex', 'mermaid'])
    )
    expect(document.getElementById(HLJS_SCRIPT_ID)).toBeNull()
  })

  it('draws a [[Name]] as a chip for a component of the project and flags one it does not have', async () => {
    const component = {
      id: 'c-1', projectId: 'p-1', name: 'Auth Service', folder: 'services/auth', summary: 'Issues tokens.', description: '',
      position: 0, createdAt: '', updatedAt: ''
    }
    const wrapper = mount(AppMarkdownEditor, {
      props: { modelValue: 'See [[auth service]] and [[Billing]].', readonly: true, components: [component] as never }
    })
    await flushPromises()
    await nextTick()

    const chips = wrapper.findAll('.rk-component-ref').map((chip) => chip.attributes('data-state'))
    expect(chips).toEqual(['found', 'missing'])

    await wrapper.setProps({ components: [{ ...component, name: 'Identity' }] as never })
    await flushPromises()
    expect(wrapper.findAll('.rk-component-ref').map((chip) => chip.attributes('data-state'))).toEqual(['missing', 'missing'])
  })

  it('asks to open a page from a click on its link, and from Enter', async () => {
    const pages = [{ title: 'Deployment', contextTitle: 'Operations', characters: 90 }]
    const wrapper = mount(AppMarkdownEditor, { props: { modelValue: 'See [[page:Deployment]] and [[page:Ghost]].', readonly: true, pages } })
    await flushPromises()
    await nextTick()
    const [deployment, ghost] = wrapper.findAll('.rk-page-ref')

    await deployment!.trigger('click')
    await deployment!.trigger('keydown', { key: 'Enter' })
    await ghost!.trigger('click')

    expect(wrapper.emitted('openPage')?.map(([title]) => title)).toEqual(['Deployment', 'Deployment'])
  })

  it('leaves a [[Name]] plain when the text belongs to no project', async () => {
    const wrapper = mount(AppMarkdownEditor, { props: { modelValue: 'See [[Auth Service]].', readonly: true } })
    await flushPromises()
    await nextTick()

    expect(wrapper.find('.rk-component-ref').attributes('data-state')).toBe('plain')
  })

  it('draws a [[Name]] in write mode as the component chip, and follows the project’s list', async () => {
    const component = {
      id: 'c-1', projectId: 'p-1', name: 'Auth Service', folder: 'services/auth', summary: 'Issues tokens.', description: '',
      position: 0, createdAt: '', updatedAt: ''
    }
    const wrapper = mount(AppMarkdownEditor, {
      props: { modelValue: 'See [[auth service]].', components: [component] as never },
      attachTo: document.body
    })
    await flushPromises()
    await nextTick()

    expect(wrapper.find('.cm-rk-ref').text()).toBe('auth service')
    expect(wrapper.find('.cm-rk-ref').classes()).not.toContain('cm-rk-ref--missing')

    await wrapper.setProps({ components: [{ ...component, name: 'Identity' }] as never })
    await flushPromises()
    await nextTick()

    expect(wrapper.find('.cm-rk-ref').classes()).toContain('cm-rk-ref--missing')
    wrapper.unmount()
  })
})
