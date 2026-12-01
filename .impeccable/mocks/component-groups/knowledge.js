/* The Knowledge tab: rail, page reader, components, Where to find it, waiting changes. */
const VERB = { 'page add': 'New page', 'page rewrite': 'Rewrite page', 'page remove': 'Remove page', 'entry add': 'New entry', 'component add': 'New component' }
const verbOf = (change) => VERB[`${change.subject} ${change.action}`]
const CREDENTIAL = /:\/\/[^/]*:[^/@]*@|[?&](token|access_token|password|secret|api_key|apikey)=/i
const isLink = (address) => /^https?:\/\//.test(address)

function menu(id, label, items, options = {}) {
  const open = state.menu === id
  return `<span class="menu-wrap">
    <button class="key ${options.cls || 'ghost icon'}" data-act="menu" data-menu="${id}" aria-haspopup="menu" aria-expanded="${open}" aria-label="${label}" title="${label}">${options.content || icon('more')}</button>
    ${open ? `<div class="menu ${options.left ? 'left' : ''}" role="menu">${items}</div>` : ''}</span>`
}
const item = (glyph, label, act, extra = '', hint = '', cls = '') =>
  `<button role="menuitem" class="${cls}" data-act="${act}" ${extra}>${icon(glyph)}<span>${label}</span>${hint ? `<small>${hint}</small>` : ''}</button>`
const said = (glyph, label, say, hint, cls) => item(glyph, label, 'say', `data-say="${say}"`, hint, cls)

function newMenu() {
  return menu('new', 'Add to the knowledge base', [
    item('page', 'New page', 'newPage'),
    said('folder', 'New area', 'Name the area in the rail, then press Enter'),
    said('upload', 'Import a markdown file', 'Choose a .md file to import as a page'),
    '<hr>',
    item('spark', 'Autoconfigure', 'launch', `data-command="/rk project:vega autoconfigure" ${needsFolder()}`, 'A session writes how to contribute, from the repository'),
    item('scan', 'Scan folder', 'launch', `data-command="/rk project:vega components" ${needsFolder()}`, 'A session records the components it finds')
  ].join(''), { cls: 'sm', content: `${icon('plus')} New ${icon('down', 10)}` })
}

const NO_FOLDER = "Set this project's folder in Settings to open a session from it"
const needsFolder = () => (state.folder ? '' : `disabled title="${NO_FOLDER}"`)

function upkeep() {
  const { read, total } = state.db.coverage
  const live = state.scan === 'running'
  const done = read === total
  const line = live ? `<span class="orb"></span> Scanning, ${read} of ${total} tasks read` : done ? `All ${total} worked tasks read` : `${read} of ${total} tasks read`
  return `<div class="upkeep">
    <span class="row small muted tab-num">${line}</span>
    <div class="tube ${live ? 'live' : done ? 'done' : ''}" role="progressbar" aria-label="Tasks read into the knowledge base" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${read}"><i style="width:${(read / total) * 100}%"></i></div>
    <div class="keys">
      ${live
        ? '<button class="key sm" data-act="say" data-say="Opens the scanning session in the terminal">Show session</button>'
        : `<button class="key sm" data-act="scanTasks" ${!state.folder ? needsFolder() : done ? 'disabled title="Every worked task has been read"' : 'title="A session reads the unread tasks and proposes what they know"'}>${icon('scan')} Scan tasks</button>`}
      <button class="key sm" data-act="launch" data-command="/rk project:vega consolidate" ${!state.folder ? needsFolder() : state.db.pages.length ? 'title="A session checks every page against the code and proposes merges, moves and removals"' : 'disabled title="There is nothing to restructure yet"'}>${icon('merge')} Restructure</button>
    </div>${state.folder ? '' : `<span class="caption" style="color:var(--warn)">${NO_FOLDER}</span>`}</div>`
}

const FILTER_FROM = 7
const FOLD_FROM = 9
const parentOf = (c) => (c.folder.includes('/') ? c.folder.slice(0, c.folder.lastIndexOf('/')) : '.')
const groupLabel = (key) => (key === '.' ? 'Project root' : key)
const componentMatch = (c, q) => !q || [c.name, c.folder, c.summary].some((t) => t.toLowerCase().includes(q))

function componentGroups(list) {
  const byKey = new Map()
  list.forEach((c) => byKey.set(parentOf(c), [...(byKey.get(parentOf(c)) || []), c]))
  const all = [...byKey].map(([key, members]) => ({ key, label: groupLabel(key), members }))
  return { groups: all.filter((g) => g.members.length > 1), alone: all.filter((g) => g.members.length === 1).map((g) => g.members[0]) }
}

function openGroupKeys(groups, selected) {
  if (state.openGroups) return state.openGroups
  const total = groups.reduce((sum, g) => sum + g.members.length, 0)
  return new Set(total < FOLD_FROM ? groups.map((g) => g.key) : groups.filter((g) => g.members.some((c) => c.id === selected)).map((g) => g.key))
}

function componentRow(c, selected, trail = '') {
  return `<a class="entry" href="#/knowledge/component/${c.id}" ${selected === c.id ? 'aria-current="page"' : ''} title="${esc(c.summary)}">${icon('box')}<span class="grow cut">${c.name}</span>${trail ? `<span class="trail cut">${trail}</span>` : ''}</a>`
}

function componentSection(selected) {
  const all = state.db.components
  const q = state.componentFilter.trim().toLowerCase()
  const listed = all.filter((c) => componentMatch(c, q))
  const { groups, alone } = componentGroups(listed)
  const open = q ? new Set(groups.map((g) => g.key)) : openGroupKeys(groups, selected)
  const anyOpen = groups.some((g) => open.has(g.key))
  const head = `<div class="rail-head"><span>Components <span class="n tab-num">${q ? `${listed.length} of ${all.length}` : all.length}</span></span>
    <span class="row" style="gap:0">${groups.length > 1 && !q ? `<button class="key ghost sm" data-act="toggleAllGroups" title="${anyOpen ? 'Fold every group' : 'Open every group'}">${anyOpen ? 'Fold all' : 'Open all'}</button>` : ''}
    <button class="key ghost icon" data-act="say" data-say="Name the component and choose its folder" aria-label="Add a component" title="Add a component">${icon('plus')}</button></span></div>`
  const filter = all.length >= FILTER_FROM ? `<div class="field-row" style="padding:0 0 6px"><label class="sr" for="comp-filter">Filter components</label><input id="comp-filter" class="field small" type="search" autocomplete="off" spellcheck="false" placeholder="Filter" value="${esc(state.componentFilter)}"></div>` : ''
  if (!all.length) return `${head}<p class="small quiet" style="padding:4px 10px">None recorded.</p>`
  if (!listed.length) return `${head}${filter}<p class="small quiet" style="padding:4px 10px">No component matches “${esc(state.componentFilter.trim())}”.</p>`
  const grouped = groups.map((g) => {
    const isOpen = open.has(g.key)
    const here = !isOpen && g.members.some((c) => c.id === selected)
    return `<button class="cgroup ${here ? 'here' : ''}" data-act="toggleGroup" data-key="${esc(g.key)}" aria-expanded="${isOpen}">${icon('down', 10)}<span class="grow cut">${esc(g.label)}</span><span class="n tab-num">${g.members.length}</span></button>
      ${isOpen ? `<div class="branch">${g.members.map((c) => componentRow(c, selected)).join('')}</div>` : ''}`
  }).join('')
  const singles = alone.map((c) => componentRow(c, selected, c.folder === '.' ? 'root' : esc(parentOf(c)))).join('')
  if (groups.length === 1 && !alone.length) return `${head}${filter}${groups[0].members.map((c) => componentRow(c, selected)).join('')}`
  return `${head}${filter}${grouped}${singles ? `<div class="alone">${singles}</div>` : ''}`
}

actions.toggleGroup = ({ key }) => {
  const { groups } = componentGroups(state.db.components)
  const selected = state.route[1] === 'component' ? state.route[2] : null
  const open = new Set(openGroupKeys(groups, selected))
  open.has(key) ? open.delete(key) : open.add(key)
  state.openGroups = open
}
actions.toggleAllGroups = () => {
  const { groups } = componentGroups(state.db.components)
  const selected = state.route[1] === 'component' ? state.route[2] : null
  state.openGroups = [...openGroupKeys(groups, selected)].length ? new Set() : new Set(groups.map((g) => g.key))
}
document.addEventListener('input', (event) => {
  if (event.target.id !== 'comp-filter') return
  state.componentFilter = event.target.value
  render()
  const field = document.getElementById('comp-filter')
  field.focus()
  field.setSelectionRange(field.value.length, field.value.length)
})

function rail() {
  const [, view = 'page', id] = state.route
  const current = (kind, key) => (view === kind && (key === undefined || (id || 'monitoring') === key) ? 'aria-current="page"' : '')
  const waiting = pending()
  const touched = (pageId) => waiting.some((c) => c.page === pageId)
  const areas = state.db.areas.map((area) => `
    <div class="area"><span class="name">${icon('down', 10)} ${area.title}</span>
      <span class="more">${menu(`area-${area.id}`, `Area ${area.title}`, [
        item('plus', 'New page here', 'newPage', `data-area="${area.id}"`),
        said('edit', 'Rename area', 'Type the new name, then press Enter'),
        said('down', 'Move area down', 'Area moved'),
        said('trash', 'Delete area', 'Its pages move to the first area', '', 'danger-item')
      ].join(''))}</span></div>
    <div class="branch">${state.db.pages.filter((p) => p.area === area.id).map((p) => `
      <a class="entry" href="#/knowledge/page/${p.id}" ${current('page', p.id)} draggable="true"><span class="grow cut">${p.title}</span>
      ${touched(p.id) ? `<span class="waits" title="A change to this page is waiting">${icon('changes', 12)}</span>` : ''}</a>`).join('')}</div>`).join('')
  return `<nav class="rail" aria-label="Knowledge base">
    <div class="rail-scroll">
      <div class="fixed"><a class="entry top-entry" href="#/knowledge/places" ${current('places')}>${icon('pin')}<span class="grow">Where to find it</span><span class="n">${state.db.entries.length}</span></a>
      <a class="entry top-entry" href="#/knowledge/changes" ${current('changes')}>${icon('changes')}<span class="grow">Waiting changes</span>${waiting.length ? `<span class="count">${waiting.length}</span>` : '<span class="n">0</span>'}</a></div>
      <div class="region"><div class="rail-head"><span>Pages</span>${newMenu()}</div>
      ${areas || '<p class="small quiet" style="padding:4px 10px">No pages yet.</p>'}</div>
      <div class="region" data-keep="components">${componentSection(view === 'component' ? id || state.db.components[0]?.id : null)}</div>
    </div>
    ${upkeep()}
  </nav>`
}

function coordinate(entry) {
  return `<div class="coord ${state.marked === entry.id ? 'marked' : ''}">
    <div class="row head"><span class="name grow">${esc(entry.name)}</span>${entry.env ? `<span class="env">${esc(entry.env)}</span>` : ''}</div>
    <div class="addr"><code>${breakable(entry.address)}</code>${isLink(entry.address)
      ? `<button class="key sm icon" data-act="openAddress" data-id="${entry.id}" aria-label="Open ${esc(entry.name)}" title="Open in the browser">${icon('open')}</button>`
      : `<button class="key sm icon" data-act="copyAddress" data-id="${entry.id}" aria-label="Copy ${esc(entry.name)}" title="Copy">${icon('copy')}</button>`}</div>
    ${entry.note ? `<span class="note small muted">${esc(entry.note)}</span>` : ''}
    <div class="from">${entry.connection ? `<span>via ${esc(entry.connection)}</span>` : ''}${entry.source ? task(entry.source) : '<span>added by you</span>'}
      <button class="key ghost icon edit" data-act="editEntry" data-id="${entry.id}" aria-label="Edit ${esc(entry.name)}" title="Edit">${icon('edit')}</button></div>
  </div>`
}

function entryForm() {
  const form = state.form
  if (!form) return ''
  const value = form.values
  const input = (key, label, cls, extra = '') => `<label class="${cls}">${label}<input class="field ${form.errors[key] ? 'invalid' : ''} ${key === 'address' ? 'mono' : ''}" name="${key}" value="${esc(value[key] || '')}" autocomplete="off" ${extra}>${form.errors[key] ? `<span class="error-line">${form.errors[key]}</span>` : ''}</label>`
  const select = (key, label, options) => `<label class="span3">${label}<select class="field" name="${key}">${options.map(([v, l]) => `<option value="${v}" ${value[key] === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`
  return `<form class="entry-form" id="entry-form" novalidate>
    ${input('name', 'Name', 'span2', 'maxlength="200" placeholder="Payments dashboard"')}
    ${input('address', 'Address: a URL, a command or a path', 'span3', 'maxlength="1000" placeholder="https://"')}
    ${input('env', 'Environment', '', 'maxlength="60" placeholder="none"')}
    ${input('note', 'Note', 'span6', 'maxlength="500" placeholder="What you see there"')}
    ${select('page', 'Page', state.db.pages.map((p) => [p.id, p.title]))}
    ${select('connection', 'Connection', [['', 'None'], ['Grafana', 'Grafana'], ['prod-eu', 'prod-eu (Kubernetes)'], ['GitHub', 'GitHub']])}
    <div class="span6 row"><span class="hint grow">The credential stays in Connections. An address holding one is refused.</span>
      <button type="button" class="key sm ghost" data-act="cancelForm">Cancel</button><button type="submit" class="key sm primary">${form.id ? 'Save entry' : 'Add entry'}</button></div>
  </form>`
}

function pageView(id) {
  const page = pageById(id) || state.db.pages[0]
  if (!page) return firstRun()
  const area = areaById(page.area)
  const change = pending().find((c) => c.page === page.id)
  const entries = entriesOf(page.id)
  const size = page.body.length.toLocaleString('en-US')
  const confirm = state.confirm === `page-${page.id}`
  return `<article class="sheet">
    <header class="sheet-head">
      <div class="grow"><h1>${page.title}</h1>
        <div class="meta"><span>${area.title}</span><span>Edited ${page.edited}</span></div></div>
      <span class="seg"><button data-act="write" data-on="false" aria-pressed="${!state.write}">Read</button><button data-act="write" data-on="true" aria-pressed="${state.write}">Write</button></span>
      ${historyKey(`page/${page.id}`, page)}
      <button class="key ghost icon" data-act="say" data-say="Cycles Narrow, Standard, Wide and Full" aria-label="Page width" title="Page width">${icon('width')}</button>
      ${menu('page', `Page ${page.title}`, [
        ...state.db.areas.filter((a) => a.id !== page.area).map((a) => said('folder', `Move to ${a.title}`, `Moved to ${a.title}`)),
        said('down', 'Move down', 'Page moved down'),
        '<hr>',
        said('upload', 'Replace from file', 'Choose a .md file to replace this page'),
        said('open', 'Export', 'Exports the page with its entries as a table'),
        item('trash', 'Delete page', 'ask', `data-key="page-${page.id}"`, '', 'danger-item'),
        `<hr><p class="tab-num">${size} of 100,000 characters</p>`
      ].join(''))}
    </header>
    ${confirm ? `<div class="confirm"><span class="grow">Delete <b>${page.title}</b>? Its ${entries.length} Where to find it ${entries.length === 1 ? 'entry goes' : 'entries go'} with it.</span><button class="key sm ghost" data-act="cancelForm">Keep page</button><button class="key sm danger" data-act="deletePage" data-id="${page.id}">Delete page and ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}</button></div>` : ''}
    ${change ? `<div class="notice ${change.stale ? 'warn' : ''}">${icon('changes')}<span class="grow">${change.stale ? 'A proposed rewrite of this page is out of date: you edited the page after it was proposed.' : `${task(change.sources[0])} proposes to ${change.action} this page.`}</span><button class="key sm" data-act="showChange" data-id="${change.id}">Review change</button></div>` : ''}
    <div class="sheet-body" data-keep="page-${page.id}">
      <div class="reader">
        <div class="prose-col">
          ${state.write
            ? `<textarea class="editor" id="editor" aria-label="Page markdown">${esc(page.body)}</textarea><div class="row" style="margin-top:10px"><span class="hint grow">Link another page with [[page:Title]].</span><button class="key sm ghost" data-act="write" data-on="false">Cancel</button><button class="key sm primary" data-act="savePage" data-id="${page.id}">Save page</button></div>`
            : `<div class="md">${markdown(page.body)}</div>${page.sources.length ? `<footer class="page-foot"><span>Built from</span>${page.sources.map(task).join('')}</footer>` : ''}`}
        </div>
        <aside class="coords" aria-label="Where to find it">
          <div class="coords-head"><h2>Where to find it</h2><button class="key sm ghost" data-act="addEntry" data-page="${page.id}">${icon('plus')} Add entry</button></div>
          ${state.form?.inline === 'page' ? entryForm() : ''}
          <div class="list">${entries.map(coordinate).join('') || '<p class="small quiet" style="padding:8px 6px">Nothing yet. Add the URL, command or path where this can be seen.</p>'}</div>
        </aside>
      </div>
    </div>
  </article>`
}

function componentView(id) {
  const component = state.db.components.find((c) => c.id === id) || state.db.components[0]
  if (!component) return firstRun()
  return `<article class="sheet">
    <header class="sheet-head"><div class="grow"><h1>${component.name}</h1><div class="meta"><span>Component</span><span class="mono caption">${component.folder}</span></div></div>
      <span class="seg"><button aria-pressed="true">Read</button><button data-act="say" data-say="Opens the editor for the name, folder, summary and description" aria-pressed="false">Write</button></span>
      ${historyKey(`component/${component.id}`, component)}
      <button class="key ghost icon" data-act="say" data-say="Cycles Narrow, Standard, Wide and Full" aria-label="Page width" title="Page width">${icon('width')}</button>
      ${menu('component', `Component ${component.name}`, [said('down', 'Move down', 'Component moved down'), said('open', 'Export', 'Exports the component'), said('trash', 'Delete component', 'Asks first, then deletes the component', '', 'danger-item')].join(''))}
    </header>
    <div class="sheet-body"><div class="prose-col"><p class="md" style="margin-bottom:22px;font-size:var(--title)">${component.summary}</p><div class="md">${markdown(component.description)}</div></div></div>
  </article>`
}

function ledgerRows() {
  const query = state.filter.trim().toLowerCase()
  const found = state.db.entries.filter((e) => [e.name, e.address, e.note, e.env, pageById(e.page)?.title].join(' ').toLowerCase().includes(query))
  if (!found.length) {
    return `<div class="blank">${state.db.entries.length ? `Nothing matches <b>${esc(state.filter)}</b>. The filter reads names, addresses, notes, environments and pages.` : 'No entries yet. A session proposes them from the tasks it reads, or add one yourself.'}</div>`
  }
  return found.map((entry) => {
    if (state.form?.id === entry.id && state.form.inline === 'ledger') return entryForm()
    if (state.confirm === `entry-${entry.id}`) return `<div class="confirm"><span class="grow">Delete <b>${esc(entry.name)}</b> from ${pageById(entry.page).title}?</span><button class="key sm ghost" data-act="cancelForm">Keep entry</button><button class="key sm danger" data-act="deleteEntry" data-id="${entry.id}">Delete entry</button></div>`
    const page = pageById(entry.page)
    return `<div class="ledger-row" role="row">
      <span role="cell" class="grow"><span style="font-weight:500">${esc(entry.name)}</span>${entry.note ? `<br><span class="small quiet">${esc(entry.note)}</span>` : ''}<span class="narrow-only caption quiet">on <a href="#/knowledge/page/${page.id}">${page.title}</a></span></span>
      <span role="cell"><code>${breakable(entry.address)}</code>${entry.connection ? `<br><span class="caption quiet">via ${esc(entry.connection)}</span>` : ''}</span>
      <span role="cell">${entry.env ? `<span class="env">${esc(entry.env)}</span>` : '<span class="quiet small">none</span>'}</span>
      <span role="cell" class="wide-only cut small"><a href="#/knowledge/page/${page.id}">${page.title}</a></span>
      <span role="cell" class="wide-only">${entry.source ? task(entry.source) : '<span class="quiet small">you</span>'}</span>
      <span role="cell" class="acts">${isLink(entry.address)
        ? `<button class="key sm icon" data-act="openAddress" data-id="${entry.id}" aria-label="Open ${esc(entry.name)}" title="Open in the browser">${icon('open')}</button>`
        : `<button class="key sm icon" data-act="copyAddress" data-id="${entry.id}" aria-label="Copy ${esc(entry.name)}" title="Copy">${icon('copy')}</button>`}
        <button class="key ghost icon" data-act="editEntry" data-id="${entry.id}" data-inline="ledger" aria-label="Edit ${esc(entry.name)}" title="Edit">${icon('edit')}</button>
        <button class="key danger-quiet icon" data-act="ask" data-key="entry-${entry.id}" aria-label="Delete ${esc(entry.name)}" title="Delete">${icon('trash')}</button></span>
    </div>`
  }).join('')
}

function placesView() {
  return `<section class="sheet" aria-label="Where to find it">
    <header class="sheet-head"><div class="grow"><h1>Where to find it</h1><div class="meta">Every address of the project: dashboards, clusters, pipelines, commands and paths.</div></div></header>
    <div class="toolbar"><label class="filter"><span class="sr">Filter entries</span>${icon('search')}<input class="field" id="filter" placeholder="Filter by name, address, note or environment" value="${esc(state.filter)}" autocomplete="off"></label><span class="grow"></span>
      <button class="key sm" data-act="addEntry" data-inline="ledger" ${state.db.pages.length ? '' : 'disabled title="An entry belongs to a page. Write one first."'}>${icon('plus')} Add entry</button></div>
    ${state.form?.inline === 'ledger' && !state.form.id ? entryForm() : ''}
    <div class="sheet-body" role="table" data-keep="ledger">
      <div class="ledger-row head" role="row"><span>Name</span><span>Address</span><span>Environment</span><span class="wide-only">Page</span><span class="wide-only">From</span><span></span></div>
      <div id="rows">${ledgerRows()}</div>
    </div>
  </section>`
}

/* Line diff, so a change shows what it keeps, removes and adds. */
function diff(before, after) {
  const l = before.split('\n'), r = after.split('\n')
  const len = Array.from({ length: l.length + 1 }, () => new Array(r.length + 1).fill(0))
  for (let i = l.length - 1; i >= 0; i--) for (let j = r.length - 1; j >= 0; j--) len[i][j] = l[i] === r[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1])
  const rows = []
  let i = 0, j = 0
  while (i < l.length || j < r.length) {
    if (i < l.length && j < r.length && l[i] === r[j]) rows.push(['same', l[i++], r[j++]])
    else if (i < l.length && (j === r.length || len[i + 1][j] >= len[i][j + 1])) rows.push(['removed', l[i++], null])
    else rows.push(['added', null, r[j++]])
  }
  return rows
}
const line = (kind, text) => `<div class="line ${text === null ? 'gap' : kind}">${text === null ? '' : esc(text) || ' '}</div>`

function comparison(before, after, result = 'After you accept') {
  const rows = diff(before, after)
  return `<div class="compare two">
      <section><h3>Now</h3>${rows.map(([kind, was]) => line(kind === 'removed' ? 'removed' : '', was)).join('')}</section>
      <section><h3>${result}</h3>${rows.map(([kind, , is]) => line(kind === 'added' ? 'added' : '', is)).join('')}</section></div>
    <div class="compare one unified"><section><h3>Removed lines are marked −, added lines +</h3>${rows.map(([kind, was, is]) => line(kind === 'same' ? '' : kind, `${kind === 'removed' ? '− ' : kind === 'added' ? '+ ' : '  '}${was ?? is}`)).join('')}</section></div>`
}
const block = (title, kind, text) => `<div class="compare one"><section><h3>${title}</h3>${text.split('\n').map((t) => line(kind, t)).join('')}</section></div>`
const facts = (title, pairs) => `<div class="compare one"><section><h3>${title}</h3><dl class="facts">${pairs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></section></div>`

function changeDetail(change) {
  if (change.subject === 'entry') {
    const e = change.entry
    return facts('Entry that would be added', [['Page', esc(e.page)], ['Name', esc(e.name)], ['Address', `<span class="mono caption">${esc(e.address)}</span>`], ['Environment', e.env], ['Note', esc(e.note)], ['Connection', e.connection]])
  }
  if (change.subject === 'component') {
    const c = change.component
    return facts('Component that would be added', [['Name', c.name], ['Folder', `<span class="mono caption">${c.folder}</span>`], ['Summary', c.summary], ['Description', `<div class="md">${markdown(c.description)}</div>`]])
  }
  if (change.action === 'add') return block(`Page that would be added to ${areaById(change.area).title}`, 'added', change.after)
  const page = pageById(change.page)
  if (change.action === 'remove') {
    const gone = entriesOf(page.id)
    return block('Page that would be removed', 'removed', page.body) +
      (gone.length ? `<p class="also">Also removes ${gone.length} Where to find it ${gone.length === 1 ? 'entry' : 'entries'}: ${gone.map((e) => `<b>${esc(e.name)}</b> <span class="mono caption">${esc(e.address)}</span>`).join(', ')}</p>` : '')
  }
  if (change.stale) {
    return `<p class="small muted" style="margin-bottom:8px">The page as it is now, against what was proposed. Your Reviews section is not in the proposal.</p>` + comparison(page.body, change.after)
  }
  return comparison(page.body, change.after)
}

const neededBy = (change) => change.needs && pending().find((c) => c.id === change.needs)

function blocker(change) {
  if (change.stale) return `<span>Out of date: you edited this page after it was proposed. Reject it, or run Restructure to have it proposed again.</span>`
  const needed = neededBy(change)
  if (needed) return `<span>Needs the new page first. <a href="#/knowledge/changes" data-act="openChange" data-id="${needed.id}">Show new page ${needed.title}</a></span>`
  if (change.needs && !pageByTitle(change.entry.page)) return `<span>The new page ${change.entry.page} was rejected, so this entry has no page. Reject it.</span>`
  return ''
}

function changeCard(change) {
  const open = state.openChange === change.id
  const off = blocker(change)
  return `<article class="change ${open ? 'open' : ''}">
    <div class="change-top">
      <span class="verb">${icon(change.subject === 'entry' ? 'pin' : change.subject === 'component' ? 'box' : 'page')} ${verbOf(change)}</span>
      <div style="min-width:0">
        <button class="change-title" data-act="openChange" data-id="${change.id}" aria-expanded="${open}">${esc(change.title)}</button>
        <div class="change-meta">${change.stale ? '<span class="pill warn">Out of date</span>' : ''}${neededBy(change) ? `<span class="pill">Needs page ${neededBy(change).title} first</span>` : ''}${change.via ? `<span>from ${change.via}</span>` : ''}${change.sources.map(task).join('')}<span class="quiet">${change.age}</span></div>
        ${open ? '' : `<p class="small muted cut" style="margin-top:4px">${esc(change.reason)}</p>`}
      </div>
      <div class="change-keys">
        <button class="key ${open ? '' : 'ghost'}" data-act="reject" data-id="${change.id}">Reject</button>
        <button class="key ${open && !off ? 'primary' : off ? '' : 'ghost'}" data-act="accept" data-id="${change.id}" ${off ? 'disabled' : ''}>Accept</button>
      </div>
    </div>
    ${open ? `<div class="change-body"><p class="reason">${esc(change.reason)}</p>${off ? `<div class="why-off">${off}</div>` : ''}${changeDetail(change)}</div>` : ''}
  </article>`
}

function changesView() {
  const list = pending()
  if (list.length && !list.some((c) => c.id === state.openChange)) state.openChange = list[0].id
  const settled = state.db.history
  return `<section class="changes" aria-label="Waiting changes" data-keep="changes">
    <header class="changes-head"><h1>Waiting changes</h1><span class="small quiet">${list.length ? `${list.length} waiting, nothing changes until you accept` : ''}</span><span class="grow"></span>
      ${list.length ? (state.confirm === 'reject-all'
        ? `<span class="small">Reject all ${list.length} changes?</span><button class="key sm ghost" data-act="cancelForm">Keep them</button><button class="key sm danger" data-act="rejectAll">Reject ${list.length}</button>`
        : `<button class="key sm ghost" data-act="ask" data-key="reject-all">Reject all ${list.length}</button><button class="key sm" data-act="acceptAll">Accept all ${list.length}</button>`) : ''}
    </header>
    ${state.refusal ? `<div class="refusal" role="alert"><span class="grow">${state.refusal.text}</span><button class="key sm" data-act="openChange" data-id="${state.refusal.id}">Show it</button></div>` : ''}
    ${list.map(changeCard).join('') || '<div class="sheet"><div class="blank">Nothing waits. Sessions propose changes when they finish a task, when you scan or restructure, and from <b>Add to knowledge</b>.</div></div>'}
    ${settled.length ? `<button class="key sm ghost" data-act="settled" style="margin:14px 0 6px" aria-expanded="${state.settledOpen}">${icon(state.settledOpen ? 'down' : 'right', 12)} Settled ${settled.length}</button>` : ''}
    ${state.settledOpen ? `<div class="sheet">${settled.map((h) => `<div class="settled-row"><span>${h.label}</span><span class="row"><span style="color:var(--text)">${h.title}</span>${task(h.source)}</span><span class="pill ${h.state === 'Accepted' ? 'done' : ''}">${h.state}</span><span class="quiet">${h.when}</span><span>${h.removed ? `<button class="key sm" data-act="restoreRemoved" data-id="${h.id}">Restore</button>` : ''}</span></div>`).join('')}</div>` : ''}
  </section>`
}

function firstRun() {
  const { total } = state.db.coverage
  const scanning = state.scan === 'running'
  return `<div class="sheet"><div class="first-run">
    <h1>${scanning ? 'Reading the worked tasks' : `Vega has ${total} worked tasks and no knowledge yet`}</h1>
    <p>${scanning ? 'Proposals appear in Waiting changes as the session reads. If it stops half way, the next scan reads only the rest.' : 'What those tasks learned is still inside them. A scan reads them a few at a time and proposes pages and addresses. Nothing is written until you accept it.'}</p>
    <dl><dt>Pages by area</dt><dd>How a part of the project works and how to run it.</dd><dt>Where to find it</dt><dd>The dashboards, clusters, pipelines and commands those tasks named.</dd></dl>
    <div class="row wrap">${scanning ? '<button class="key primary" data-act="say" data-say="Opens the scanning session in the terminal">Show session</button>' : `<button class="key primary" data-act="scanTasks">${icon('scan')} Scan ${total} tasks</button>`}
      <button class="key" data-act="newPage">New page</button><button class="key" data-act="say" data-say="Choose a .md file to import as a page">Import a file</button>
      <button class="key ghost" data-act="launch" data-command="/rk project:vega autoconfigure">Autoconfigure</button></div>
  </div></div>`
}

views.knowledge = () => {
  const [, view = 'page', id] = state.route
  const empty = !state.db.pages.length
  const history = state.route[3] === 'history'
  const body = view === 'places' ? placesView() : view === 'changes' ? changesView() : empty ? firstRun() : history ? historyView(view, id) : view === 'component' ? componentView(id) : pageView(id)
  return projectFrame('knowledge', `<div class="knowledge">${rail()}<div class="pane">${body}</div></div>`)
}

/* history: each page and component keeps the last five texts an accepted change, a session or a restore replaced */
const KEPT = 5
const snapshotOf = (record, why, source) => ({
  why, source, when: 'just now',
  ...(record.body === undefined ? { summary: record.summary, description: record.description } : { body: record.body, entries: entriesOf(record.id).map((e) => ({ ...e })) })
})
const keep = (record, version) => { record.versions = [version, ...(record.versions || [])].slice(0, KEPT) }
const textOf = (version) => version.body ?? `${version.summary}\n\n${version.description}`

const historyKey = (path, record) => `<a class="key sm" href="#/knowledge/${path}/history">${icon('history')} History <span class="count">${record.versions?.length || 0}</span></a>`

function entryDifference(page, version) {
  const same = (a, b) => ['name', 'address', 'env', 'note', 'connection'].every((key) => a[key] === b[key])
  const now = entriesOf(page.id)
  const back = version.entries.filter((then) => !now.some((entry) => same(entry, then)))
  const gone = now.filter((entry) => !version.entries.some((then) => same(entry, then)))
  const list = (title, entries) => (entries.length ? `<p class="also">${title} ${entries.map((e) => `<b>${esc(e.name)}</b> <span class="mono caption">${breakable(e.address)}</span>`).join(', ')}</p>` : '')
  return list('Restoring brings back these entries:', back) + list('Restoring removes these entries:', gone) || '<p class="also">Its Where to find it entries stay as they are.</p>'
}

function historyView(kind, id) {
  const record = kind === 'component' ? state.db.components.find((c) => c.id === id) : pageById(id)
  if (!record) return firstRun()
  const versions = record.versions || []
  const chosen = versions[state.version]
  const name = record.title || record.name
  return `<article class="sheet">
    <header class="sheet-head"><div class="grow"><h1>History of ${name}</h1><div class="meta">The last ${KEPT} texts that an accepted change, a session or a restore replaced. Your own saves are not kept.</div></div>
      <a class="key sm" href="#/knowledge/${kind}/${record.id}">${icon('left', 12)} Back to ${name}</a></header>
    ${chosen ? `<div class="sheet-body"><div class="history">
      <ol class="versions" aria-label="Versions of ${name}">${versions.map((v, index) => `<li><button class="entry" data-act="pickVersion" data-index="${index}" ${index === state.version ? 'aria-current="page"' : ''}><span class="grow"><b>${v.when}</b><small>${v.why}</small></span></button></li>`).join('')}</ol>
      <div class="version">
        <div class="row wrap" style="margin-bottom:12px"><span class="small muted grow">Until ${chosen.when}. ${chosen.why}${chosen.source ? ' for' : ''} ${chosen.source ? task(chosen.source) : ''}</span>
          <button class="key primary" data-act="restore" data-kind="${kind}" data-id="${record.id}">Restore this version</button></div>
        ${comparison(textOf(record), textOf(chosen), 'After you restore')}
        ${kind === 'page' ? entryDifference(record, chosen) : ''}
        <p class="hint" style="margin-top:14px">Restoring keeps the text of now as a new version, so you can go back to it.</p>
      </div></div></div>`
      : `<div class="blank">No earlier version of ${name}. One is kept each time an accepted change or a session replaces it.</div>`}
  </article>`
}

actions.pickVersion = ({ index }) => { state.version = Number(index) }
actions.restore = ({ kind, id }) => {
  const record = kind === 'component' ? state.db.components.find((c) => c.id === id) : pageById(id)
  const version = record.versions[state.version]
  keep(record, snapshotOf(record, 'Replaced by a restore'))
  if (kind === 'component') Object.assign(record, { summary: version.summary, description: version.description })
  else {
    Object.assign(record, { body: version.body, edited: 'just now, restored' })
    state.db.entries = [...state.db.entries.filter((e) => e.page !== id), ...version.entries.map((e) => ({ ...e }))]
    pending().filter((c) => c.page === id).forEach((c) => { c.stale = true })
  }
  state.version = 0
  toast(`${record.title || record.name} restored to the version from ${version.when}`)
}
actions.restoreRemoved = ({ id }) => {
  const settled = state.db.history.find((h) => h.id === id)
  state.db.pages.push(settled.removed.page)
  state.db.entries.push(...settled.removed.entries)
  delete settled.removed
  toast(`${settled.title} restored with its entries`)
}

/* actions */
const entryById = (id) => state.db.entries.find((e) => e.id === id)
actions.openAddress = ({ id }) => toast('Opens in your browser', entryById(id).address)
actions.copyAddress = ({ id }) => { navigator.clipboard?.writeText(entryById(id).address).catch(() => {}); toast('Copied', entryById(id).address) }
actions.launch = ({ command }) => { state.session = command; toast('Session started', command) }
actions.scanTasks = () => { state.scan = 'running'; state.db.coverage.read = state.db.coverage.read || 5; actions.launch({ command: '/rk project:vega harvest' }) }
actions.write = ({ on }) => { state.write = on === 'true' }
actions.savePage = ({ id }) => {
  Object.assign(pageById(id), { body: $('#editor').value, edited: 'just now, by you' })
  pending().filter((c) => c.page === id).forEach((c) => { c.stale = true })
  state.write = false
  toast('Page saved')
}
actions.newPage = ({ area }) => {
  if (!state.db.areas.length) state.db.areas.push({ id: 'operations', title: 'Operations' })
  const id = `page-${Date.now()}`
  state.db.pages.push({ id, area: area || state.db.areas[0].id, title: 'Untitled page', edited: 'just now, by you', sources: [], body: '## Title the first section\nWrite what a developer needs again.' })
  location.hash = `#/knowledge/page/${id}`
}
actions.ask = ({ key }) => { state.confirm = key; state.form = null }
actions.cancelForm = () => { state.form = null; state.confirm = null }
actions.deletePage = ({ id }) => {
  state.db.pages = state.db.pages.filter((p) => p.id !== id)
  state.db.entries = state.db.entries.filter((e) => e.page !== id)
  state.db.changes = state.db.changes.filter((c) => c.page !== id)
  state.confirm = null
  location.hash = '#/knowledge'
}
actions.deleteEntry = ({ id }) => { state.db.entries = state.db.entries.filter((e) => e.id !== id); state.confirm = null; toast('Entry deleted') }
actions.addEntry = ({ page, inline: where }) => { state.form = { id: null, inline: where || 'page', errors: {}, values: { page: page || state.db.pages[0].id, connection: '' } } }
actions.editEntry = ({ id, inline: where }) => {
  state.form = { id, inline: where || 'page', errors: {}, values: { ...entryById(id) } }
}
document.addEventListener('submit', (event) => {
  event.preventDefault()
  const values = Object.fromEntries(new FormData(event.target))
  const errors = {}
  if (!values.name.trim()) errors.name = 'Name the entry.'
  else if (state.db.entries.some((e) => e.id !== state.form.id && e.name.toLowerCase() === values.name.trim().toLowerCase() && e.env.toLowerCase() === values.env.trim().toLowerCase())) errors.name = `${esc(values.name)} already exists${values.env ? ` for ${esc(values.env)}` : ''}.`
  if (!values.address.trim()) errors.address = 'Give a URL, a command or a path.'
  else if (CREDENTIAL.test(values.address)) errors.address = 'This address holds a credential. Remove it, and keep the credential in Connections.'
  Object.assign(state.form, { values: { ...state.form.values, ...values }, errors })
  if (!Object.keys(errors).length) {
    if (state.form.id) Object.assign(entryById(state.form.id), values)
    else state.db.entries.push({ ...values, id: `e${Date.now()}`, source: '' })
    toast(state.form.id ? 'Entry saved' : 'Entry added')
    state.form = null
  }
  render()
})
document.addEventListener('input', (event) => {
  if (event.target.id !== 'filter') return
  state.filter = event.target.value
  $('#rows').innerHTML = ledgerRows()
})

function apply(change) {
  const db = state.db
  const id = change.title.toLowerCase().replace(/\W+/g, '-')
  if (change.subject === 'component') db.components.push({ id, ...change.component })
  else if (change.subject === 'entry') {
    const page = pageByTitle(change.entry.page)
    keep(page, snapshotOf(page, 'Replaced by an accepted new entry', change.sources[0]))
    db.entries.push({ ...change.entry, id: change.id, page: page.id, source: change.sources[0] })
  } else if (change.action === 'add') db.pages.push({ id, area: change.area, title: change.title, body: change.after, edited: 'just now', sources: change.sources })
  else if (change.action === 'rewrite') {
    const page = pageById(change.page)
    keep(page, snapshotOf(page, 'Replaced by an accepted rewrite', change.sources[0]))
    Object.assign(page, { body: change.after, edited: 'just now' })
  } else {
    db.pages = db.pages.filter((p) => p.id !== change.page)
    db.entries = db.entries.filter((e) => e.page !== change.page)
  }
}
function settle(change, outcome, removed) {
  state.db.changes = state.db.changes.filter((c) => c !== change)
  state.db.history.unshift({ id: change.id, label: verbOf(change), title: change.title, source: change.sources[0], state: outcome, when: 'just now', removed })
}
function accepted(change) {
  const page = change.action === 'remove' ? pageById(change.page) : null
  const removed = page && { page, entries: entriesOf(page.id) }
  apply(change)
  settle(change, 'Accepted', removed)
}
const changeById = (id) => pending().find((c) => c.id === id)
actions.openChange = ({ id }) => { state.openChange = id }
actions.showChange = ({ id }) => { state.openChange = id; location.hash = '#/knowledge/changes' }
actions.accept = ({ id }) => { const change = changeById(id); accepted(change); state.refusal = null; toast(`${verbOf(change)} ${change.title}: applied`) }
actions.reject = ({ id }) => { const change = changeById(id); settle(change, 'Rejected'); state.refusal = null; toast(`${verbOf(change)} ${change.title}: rejected, nothing changed`) }
actions.acceptAll = () => {
  const stale = pending().filter((c) => c.stale || (c.needs && !neededBy(c) && !pageByTitle(c.entry.page)))
  if (stale.length) {
    state.refusal = { id: stale[0].id, text: `Nothing was accepted. These cannot be applied: ${stale.map((c) => c.title).join(', ')}. Reject ${stale.length === 1 ? 'it' : 'them'}, then accept all.` }
    return
  }
  const order = (c) => (c.action === 'remove' ? 3 : c.subject === 'page' ? 0 : c.subject === 'entry' ? 1 : 2)
  const all = [...pending()].sort((a, b) => order(a) - order(b))
  all.forEach(accepted)
  state.refusal = null
  toast(`${all.length} changes applied`)
}
actions.rejectAll = () => { [...pending()].forEach((c) => settle(c, 'Rejected')); state.confirm = null }
actions.settled = () => { state.settledOpen = !state.settledOpen }
