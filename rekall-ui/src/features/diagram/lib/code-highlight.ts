import { shallowRef } from 'vue'
import type { HLJSApi } from 'highlight.js'

/**
 * One line of code as coloured tokens rather than an HTML string, so the excerpt renders text
 * nodes only. highlight.js escapes the source; its markup is read back here, never injected.
 */
export interface CodeToken {
  readonly text: string
  readonly classes: string
}

const highlighter = shallowRef<HLJSApi | null>(null)
let loading: Promise<void> | null = null

/** Plain until highlight.js has downloaded, then coloured: a view that called it redraws by itself. */
export function highlightLine(text: string, language: string | null): CodeToken[] {
  if (!language || typeof DOMParser === 'undefined') return [{ text, classes: '' }]
  const hljs = highlighter.value
  if (!hljs) {
    loadHighlighter()
    return [{ text, classes: '' }]
  }
  if (!hljs.getLanguage(language)) return [{ text, classes: '' }]
  const html = hljs.highlight(text, { language, ignoreIllegals: true }).value
  const body = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body
  const tokens: CodeToken[] = []
  collect(body, [], tokens)
  return tokens
}

/** Whether `highlightLine` colours yet; reactive, so a cache of its tokens knows when to keep them. */
export function highlighterReady(): boolean {
  return highlighter.value !== null
}

/** Starts the one download of highlight.js and its theme. A failed download leaves code plain and is tried again on the next line. */
function loadHighlighter(): void {
  loading ??= Promise.all([import('highlight.js/lib/common'), import('highlight.js/styles/github-dark.css')]).then(
    ([module]) => {
      highlighter.value = module.default
    },
    () => {
      loading = null
    }
  )
}

function collect(node: Node, classes: readonly string[], into: CodeToken[]): void {
  node.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      into.push({ text: child.textContent ?? '', classes: classes.join(' ') })
      return
    }
    if (child instanceof Element) collect(child, [...classes, ...Array.from(child.classList)], into)
  })
}
