/* Shell, router and actions. Views register themselves in `views`, behaviour in `actions`. */
const state = {
  db: Object.assign(window.seed(), { components: componentsOf('monorepo') }),
  dataset: 'filled',
  scale: 'monorepo',
  openGroups: null,
  componentFilter: '',
  scan: 'idle',
  folder: true,
  taskDone: false,
  route: [],
  menu: null,
  write: false,
  filter: '',
  form: null,
  confirm: null,
  marked: null,
  openChange: null,
  version: 0,
  refusal: null,
  settledOpen: false,
  proposals: true,
  reviewWrites: false,
  session: null,
  search: null
}
const views = {}
const actions = {}

const $ = (selector) => document.querySelector(selector)
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

const ICONS = {
  menu: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11',
  down: 'm4 6 4 4 4-4',
  left: 'm10 4-4 4 4 4',
  right: 'm6 4 4 4-4 4',
  plus: 'M8 3v10M3 8h10',
  search: 'M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm3.6-1.4L14 14',
  pin: 'M8 14s4.5-4.2 4.5-8a4.500 4.500 0 0 0-9 0c0 3.800 4.5 8 4.500 8Zm0-6.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3Z',
  changes: 'M5 2.500v7M1.500 6h7M8 12.500h6.500',
  page: 'M4 2h5.500L13 5.500V14H4ZM9.500 2v3.500H13M6.500 8.500h4M6.500 11h4',
  box: 'M8 1.800 13.800 5v6L8 14.200 2.200 11V5ZM2.200 5 8 8.200 13.800 5M8 8.200v6',
  open: 'M9 3h4v4M13 3 7.500 8.500M11.500 9.500V13h-9V4h3.500',
  copy: 'M6 6h7.500v7.500H6ZM10 6V2.500H2.500V10H6',
  edit: 'M3 13l.7-3L11 2.700 13.300 5 6 12.300ZM9.500 4.200l2.300 2.300',
  trash: 'M3 4.500h10M6.500 4.500V3h3v1.500M4.500 4.500l.6 9h5.800l.6-9',
  more: 'M3.500 8h.01M8 8h.01M12.500 8h.01',
  width: 'M2 3v10M14 3v10M4.500 8h7M6.500 6l-2 2 2 2M9.500 6l2 2-2 2',
  book: 'M8 4C6.500 2.800 4.500 2.500 2 2.800v9.700c2.500-.3 4.500 0 6 1.200 1.500-1.200 3.500-1.500 6-1.200V2.800c-2.500-.3-4.500 0-6 1.200Zm0 0v9.700',
  spark: 'M8 1.800 9.300 6.700 14.200 8 9.300 9.300 8 14.200 6.700 9.300 1.800 8 6.700 6.700Z',
  upload: 'M8 10V2.500M5 5l3-3 3 3M2.500 10v3.500h11V10',
  folder: 'M2 4.500h4l1.500 1.800H14V13H2Z',
  scan: 'M2.500 5V2.500H5M11 2.500h2.500V5M13.500 11v2.500H11M5 13.500H2.500V11M5 8h6',
  merge: 'M2.500 4.500h7M2.500 8h11M2.500 11.500h5M11.500 3l2 1.500-2 1.500',
  check: 'm3.500 8.500 3 3 6-7',
  play: 'M5 3.500 12.500 8 5 12.500Z',
  commit: 'M8 10.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM1.500 8h4M10.500 8h4',
  tag: 'M2.500 2.500h5l6 6-5 5-6-6ZM5.500 5.500h.01',
  history: 'M8 4.500V8l2.500 1.500M2.800 6a5.500 5.500 0 1 1 0 4M2.500 3v3.200h3.200',
  gear: 'M8 10.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400ZM8 1.500v2M8 12.500v2M1.500 8h2M12.500 8h2M3.400 3.400l1.400 1.400M11.200 11.200l1.400 1.400M12.600 3.400l-1.400 1.400M4.800 11.200l-1.400 1.400',
  queue: 'M2.500 4h11M2.500 8h7M2.500 12h9',
  fold: 'm4 3.500 4 3.500 4-3.500M4 12.500 8 9l4 3.500',
  unfold: 'M4 6.500 8 3l4 3.500M4 9.500 8 13l4-3.500'
}
const icon = (name, size = 14) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${name === 'more' ? 2.4 : 1.4}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`

const pageById = (id) => state.db.pages.find((p) => p.id === id)
const areaById = (id) => state.db.areas.find((a) => a.id === id)
const pageByTitle = (title) => state.db.pages.find((p) => p.title === title)
const entriesOf = (pageId) => state.db.entries.filter((e) => e.page === pageId)
const pending = () => state.db.changes
const breakable = (address) => esc(address).replace(/([/?=.])(?=[^/])/g, '$1<wbr>')
const task = (code) => `<a class="chip" href="#/task/plan" title="Open ${code}">task:${code}</a>`

/* A markdown subset: headings, paragraphs, lists, tables, inline code and page links. */
function inline(text) {
  return esc(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[\[page:([^\]]+)\]\]/g, (_, title) => {
      const page = pageByTitle(title)
      return page ? `<a href="#/knowledge/page/${page.id}">${title}</a>` : `<span class="quiet">${title} (not written yet)</span>`
    })
}
function markdown(source) {
  return source.trim().split(/\n\n+/).map((block) => {
    const lines = block.split('\n')
    let html = ''
    if (lines[0].startsWith('## ')) html += `<h2>${inline(lines.shift().slice(3))}</h2>`
    if (!lines.length) return html
    if (lines[0].startsWith('|')) {
      const cells = (line) => line.split('|').slice(1, -1).map((c) => c.trim())
      const [head, , ...rows] = lines
      return html + `<table><thead><tr>${cells(head).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    }
    if (/^\d+\. /.test(lines[0])) return html + `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`
    if (lines[0].startsWith('- ')) return html + `<ul>${lines.map((l) => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`
    return html + `<p>${lines.map(inline).join('<br>')}</p>`
  }).join('')
}

function toast(message, command) {
  const node = document.createElement('div')
  node.className = 'toast'
  node.innerHTML = esc(message) + (command ? `<code>${esc(command)}</code>` : '')
  $('#toast').append(node)
  setTimeout(() => node.remove(), 4200)
}

function header() {
  const waiting = pending().length
  return `<header class="top">
    <div class="row">
      <div class="capsule arrows"><button aria-label="Back" onclick="history.back()">${icon('left')}</button><button aria-label="Forward" onclick="history.forward()">${icon('right')}</button></div>
      <a class="key menu-key" href="#/review">${icon('menu')} ${state.route[0] === 'review' ? 'Review' : state.route[0] === 'task' ? 'Task' : 'Projects'} ${icon('down', 12)}</a>
      <span class="key menu-key shed">${icon('folder')} Vega ${icon('down', 12)}</span>
    </div>
    <button class="search-field" data-act="search"><span style="color:var(--anchor)">/rk</span><span class="chip">${state.route[0] === 'task' ? 'task:VG-12' : 'project:vega'}</span><span class="grow"></span><kbd>⌘K</kbd></button>
    <div class="top-right">
      <span class="provider" title="Claude">${icon('spark', 18)}</span>
      <div class="capsule">
        <span title="Account usage"><b style="color:var(--text);font-weight:500">38%</b></span>
        <span title="Run queue">${icon('queue')}</span>
        ${state.db.claims ? `<a class="hot" href="#/review" title="1 claim waiting for review">Review ${state.db.claims}</a>` : ''}
        ${waiting ? `<a href="#/knowledge/changes" title="${waiting} knowledge changes waiting">${icon('book')} <span class="tab-num">${waiting}</span></a>` : ''}
      </div>
      <div class="capsule shed"><span title="Tags">${icon('tag')}</span><span title="Settings">${icon('gear')}</span></div>
    </div>
  </header>`
}

function projectFrame(tab, body) {
  const waiting = pending().length
  const quietCount = state.route[1] === 'changes' || state.route[3] === 'history' || state.route[1] === 'places' && state.form || state.write || state.form
  const tabs = [['tasks', 'Tasks', 14], ['blueprint', 'Blueprint'], ['knowledge', 'Knowledge'], ['diagrams', 'Diagrams'], ['deployment', 'Deployment'], ['connections', 'Connections'], ['settings', 'Settings']]
  const target = { blueprint: '#/blueprint', knowledge: '#/knowledge', settings: '#/settings' }
  return `<div class="screen">
    <div class="scope"><span class="mark">A</span><span class="company">Acme Payments</span><span class="quiet">/</span><b style="font-weight:600">Vega</b> ${icon('down', 12)}
      <span class="chip">/rk project:vega</span><button class="key ghost icon" aria-label="Copy the anchor" data-act="say" data-say="Copied /rk project:vega">${icon('copy')}</button><span class="pill progress">Active</span></div>
    <nav class="tabs" aria-label="Project">${tabs.map(([key, label, n]) => `<a href="${target[key] || location.hash}" ${key === tab ? 'aria-current="page"' : ''} ${target[key] ? '' : 'data-act="say" data-say="Unchanged by this task"'}>${label}${n ? `<span class="n">${n}</span>` : ''}${key === 'knowledge' && waiting ? `<span class="count ${quietCount || tab !== 'knowledge' ? '' : 'amber'}" title="${waiting} changes waiting">${waiting}</span>` : ''}</a>`).join('')}</nav>
    ${body}
  </div>`
}

function harness() {
  const seg = (key, options) => `<span class="seg">${options.map(([value, label]) => `<button data-act="harness" data-key="${key}" data-value="${value}" aria-pressed="${String(state[key]) === String(value)}">${label}</button>`).join('')}</span>`
  const links = [['#/knowledge', 'Page'], ['#/knowledge/places', 'Where to find it'], ['#/knowledge/page/monitoring/history', 'History'], ['#/knowledge/changes', 'Changes'], ['#/knowledge/component/payments-api', 'Component'], ['#/task/plan', 'Task step'], ['#/review', 'Review'], ['#/search', 'Search'], ['#/settings', 'Settings'], ['#/blueprint', 'Blueprint']]
  return `<div class="harness"><b>Mockup controls, not part of Rekall</b>
    <span class="row wrap">${links.map(([href, label]) => `<a href="${href}" ${location.hash === href ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</span>
    <span class="row">Knowledge ${seg('dataset', [['filled', 'Filled'], ['empty', 'Empty']])}</span>
    <span class="row">Components ${seg('scale', ['few', 'many', 'monorepo'].map((k) => [k, `${componentsOf(k).length}`]))}</span>
    <span class="row">Scan ${seg('scan', [['idle', 'Idle'], ['running', 'Running'], ['done', 'All read']])}</span>
    <span class="row">Folder ${seg('folder', [[true, 'Set'], [false, 'Missing']])}</span>
    <span class="row">VG-12 ${seg('taskDone', [[false, 'In progress'], [true, 'Done']])}</span>
    <a href="#/knowledge" data-act="reset">Reset data</a></div>`
}

function render() {
  const [screen = 'knowledge'] = state.route
  const kept = [...document.querySelectorAll('[data-keep]')].map((n) => [n.dataset.keep, n.scrollTop])
  $('#harness').innerHTML = harness()
  $('#app').innerHTML = header() + (views[screen] || views.knowledge)()
  $('#overlay').innerHTML = state.search ? views.palette() : ''
  kept.forEach(([key, top]) => { const node = document.querySelector(`[data-keep="${key}"]`); if (node) node.scrollTop = top })
}

function readRoute() {
  state.route = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  if (state.route[0] === 'search') {
    state.route = ['knowledge']
    state.search = { query: 'grafana', group: 'all' }
  } else state.search = null
  state.menu = null
  state.write = false
  state.form = null
  state.confirm = null
  state.refusal = null
  state.version = 0
}

window.addEventListener('hashchange', () => {
  readRoute()
  render()
  if (state.search) $('#q').focus()
})

actions.say = (data) => toast(data.say)
actions.harness = ({ key, value }) => {
  state[key] = value === 'true' ? true : value === 'false' ? false : value
  if (key === 'scale') {
    state.db.components = componentsOf(value)
    state.openGroups = null
    state.componentFilter = ''
    location.hash = `#/knowledge/component/${state.db.components[0].id}`
  }
  if (key === 'dataset') {
    state.db = window.seed()
    state.db.components = componentsOf(state.scale)
    if (value === 'empty') Object.assign(state.db, { areas: [], pages: [], entries: [], components: [], changes: [], history: [], coverage: { read: 0, total: 40 } })
    location.hash = '#/knowledge'
  }
  if (key === 'scan') state.db.coverage.read = { idle: state.dataset === 'empty' ? 0 : 20, running: 25, done: 40 }[value]
}
actions.reset = () => { state.db = window.seed(); state.db.components = componentsOf(state.scale); state.openGroups = null; state.componentFilter = ''; state.dataset = 'filled'; state.scan = 'idle'; state.session = null }
actions.menu = ({ menu }) => { state.menu = state.menu === menu ? null : menu }

document.addEventListener('click', (event) => {
  const node = event.target.closest('[data-act]')
  if (!node) {
    if (state.menu && !event.target.closest('.menu')) { state.menu = null; render() }
    return
  }
  if (node.dataset.act === 'scrim' && event.target !== node) return
  if (node.dataset.act !== 'menu') state.menu = null
  actions[node.dataset.act]?.(node.dataset, event)
  render()
  if (state.search) $('#q').focus()
})
document.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    actions.search()
    render()
    $('#q').focus()
  } else if (event.key === 'Escape') {
    Object.assign(state, { search: null, menu: null, form: null, confirm: null })
    render()
  }
})
window.addEventListener('DOMContentLoaded', () => { readRoute(); render(); if (state.search) $('#q').focus() })
