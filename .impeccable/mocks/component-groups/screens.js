/* The screens around the tab: task step, Review, search, project Settings, Blueprint. */
const STEPS = [
  { title: 'Expose Prometheus metrics', detail: 'Add `/metrics` to `payments-api` with the request counter and the duration histogram.' },
  { title: 'Build the Grafana dashboard', detail: 'Dashboard at `https://grafana.vega.example/d/payments` with error rate and latency, kept as code in `ops/grafana/payments.json`.' },
  { title: 'Alert on error rate', detail: 'Page the on-call when errors stay above 1% for 5 minutes.' }
]
let openStep = 2

function knowledgeKey(scope, cls) {
  const command = `/rk task:VG-12${scope ? ` step:${scope}` : ''} enrich`
  return `<button class="key ${cls}" data-act="launch" data-command="${command}" ${state.folder ? `title="A session proposes what ${scope ? 'this step' : 'this task'} adds to the knowledge base"` : 'disabled'}>${icon('book')} Add to knowledge</button>`
}

views.task = () => {
  const done = state.taskDone
  const stateOf = (index) => (index < 2 || done ? 'done' : 'claimed')
  const step = STEPS[openStep]
  const waiting = stateOf(openStep) === 'claimed'
  return `<div class="task-head"><div class="grow"><span class="small muted">Acme Payments · Vega</span><h1>[VG-12] Monitor the payment service</h1></div>
      <div><div class="acts">
        <button class="key" data-act="say" data-say="Unchanged by this task">${icon('commit')} Log commit</button>
        ${knowledgeKey(null, '')}
        ${done ? '' : `<button class="key" data-act="say" data-say="Unchanged by this task" ${state.folder ? '' : 'disabled'}>${icon('play')} Run here</button>`}
        <button class="key ghost icon" aria-label="Delete task">${icon('trash')}</button></div>
        ${state.folder ? '' : '<p class="off-reason">Set this project\'s folder on its page to open a session from it</p>'}</div></div>
    <nav class="tabs" aria-label="Task" style="margin:0;padding:0 24px">${['Description', 'Decisions', 'Plan', 'Changes', 'Wrapup', 'Notes', 'Time', 'Deviations'].map((t) => `<a href="#/task/plan" ${t === 'Plan' ? 'aria-current="page"' : 'data-act="say" data-say="Unchanged by this task"'}>${t}</a>`).join('')}</nav>
    <div class="task-body">
      <div class="steps">${STEPS.map((s, index) => `<button class="step" data-act="step" data-index="${index}" aria-current="${index === openStep}"><span class="seal ${stateOf(index)}">${stateOf(index) === 'done' ? icon('check', 11) : ''}</span><span>${s.title}<br><span class="caption quiet">${stateOf(index) === 'done' ? 'Done' : 'Claimed, waiting for you'}</span></span></button>`).join('')}</div>
      <section class="step-detail">
        <header><div class="grow"><h1>${step.title}</h1><div class="row" style="margin-top:8px"><span class="pill ${waiting ? 'running' : 'done'}">${waiting ? 'Claimed' : 'Done'}</span><span class="small quiet">Step ${openStep + 1} of 3</span></div></div>${knowledgeKey(openStep + 1, 'sm')}</header>
        <div class="grow" style="padding:22px 28px"><div class="md">${markdown(step.detail)}</div></div>
        ${waiting ? `<footer class="step-foot"><button class="key" data-act="say" data-say="Unchanged by this task">Send back</button><button class="key primary" data-act="acceptClaim">Accept</button></footer>` : ''}
      </section>
    </div>
    ${state.session ? `<div class="dock"><span class="orb"></span> 1 session <span class="chip">${esc(state.session)}</span></div>` : ''}`
}
actions.step = ({ index }) => { openStep = Number(index) }
actions.acceptClaim = () => { state.db.claims = 0; state.taskDone = true; toast('Step accepted') }

views.review = () => {
  const waiting = pending()
  const stale = waiting.filter((c) => c.stale).length
  const claim = state.db.claims
    ? `<article class="change open" style="padding:12px 16px"><div class="claim"><span class="seal claimed"></span>
        <div><b style="font-size:var(--title)">Alert on error rate</b><div class="change-meta">${task('VG-12')}<span>Step 3 of 3</span><span class="quiet">claimed 14 minutes ago</span></div>
          <div class="md" style="margin-top:12px"><p>The rule <code>PaymentsErrorRate</code> fires above 1% for 5 minutes and pages the on-call.</p></div></div>
        <div class="change-keys"><button class="key">Send back <kbd>S</kbd></button><button class="key primary" data-act="acceptClaim">Accept <kbd>A</kbd></button></div></div></article>`
    : `<div class="sheet"><div class="blank">${waiting.length ? 'No claim waits for you.' : 'Nothing waits for you.'}</div></div>`
  return `<div class="review-page"><div class="column">
    <header class="row" style="align-items:baseline;gap:12px;margin-bottom:12px"><h1>Review</h1><span class="small quiet">${state.db.claims} claim waiting</span></header>
    ${claim}
    ${waiting.length ? `<h2 class="group-title">Knowledge changes</h2>
      <article class="change" style="padding:11px 16px"><div class="claim" style="align-items:center">${icon('book', 18)}
        <div><b style="font-size:var(--title)">Vega</b> <span class="muted">${waiting.length} changes waiting</span><div class="change-meta"><span class="quiet">from</span>${task('VG-30')}<span class="quiet">and Restructure</span>${stale ? `<span class="pill warn">${stale} out of date</span>` : ''}</div></div>
        <a class="key ${state.db.claims ? '' : 'primary'}" href="#/knowledge/changes">Review ${waiting.length} changes</a></div></article>` : ''}
  </div></div>`
}

function hits(query) {
  const q = query.trim().toLowerCase()
  if (q.length < 3) return { knowledge: [], text: [] }
  const around = (text) => {
    const at = text.toLowerCase().indexOf(q)
    if (at < 0) return esc(text.slice(0, 120))
    const from = at > 50 ? text.indexOf(' ', at - 50) + 1 : 0
    return `${from ? '…' : ''}${esc(text.slice(from, at))}<mark>${esc(text.slice(at, at + q.length))}</mark>${esc(text.slice(at + q.length, at + q.length + 90))}`
  }
  const has = (...parts) => parts.join(' ').toLowerCase().includes(q)
  const knowledge = [
    ...state.db.pages.filter((p) => has(p.title, p.body)).map((p) => ({ kind: 'Page', title: p.title, text: around(p.body.replace(/[#`|]/g, '').replace(/\s+/g, ' ')), page: p.id })),
    ...state.db.entries.filter((e) => has(e.name, e.address, e.note, e.env)).map((e) => ({ kind: 'Where to find it', title: e.name, text: around(e.address), page: e.page, entry: e.id }))
  ]
  const text = [
    { kind: 'Description', title: 'Monitor the payment service', body: 'Error rate and latency of the payment service on a Grafana dashboard, with alerts.' },
    ...STEPS.map((s) => ({ kind: 'Step', title: s.title, body: s.detail.replace(/`/g, '') }))
  ].filter((h) => has(h.title, h.body)).map((h) => ({ ...h, text: around(h.body) }))
  return { knowledge, text }
}

function results() {
  const { query, group } = state.search
  const found = hits(query)
  const section = (title, list) => (list.length ? `<h3>${title}</h3>${list.map((h) => `<button class="hit" data-act="goHit" data-page="${h.page || ''}" data-entry="${h.entry || ''}"><span class="kind">${h.kind}</span><span style="min-width:0"><b style="font-weight:600">${esc(h.title)}</b><p>${h.text}</p></span><span class="row caption"><span class="muted">vega</span><span class="chip">${h.page ? 'project:vega' : 'task:VG-12'}</span></span></button>`).join('')}` : '')
  const body = (group !== 'text' ? section('Knowledge', found.knowledge) : '') + (group !== 'knowledge' ? section('In the text of tasks', found.text) : '')
  return body || `<div class="blank">${query.trim().length < 3 ? 'Type three characters to search the text.' : 'Nothing found.'}</div>`
}

views.palette = () => {
  const { query, group } = state.search
  const found = hits(query)
  const groups = [['all', 'All', null], ['projects', 'Projects', 0], ['tasks', 'Tasks', 0], ['notes', 'Notes', 0], ['knowledge', 'Knowledge', found.knowledge.length], ['go', 'Go to', 0], ['text', 'In the text', found.text.length]]
  return `<div class="scrim" data-act="scrim"><div class="palette" role="dialog" aria-label="Search">
    <label class="palette-in"><span class="mono" style="color:var(--anchor)">/rk</span><input id="q" value="${esc(query)}" autocomplete="off" aria-label="Search"></label>
    <div class="groups" id="groups">${groups.map(([key, label, n]) => `<button data-act="group" data-group="${key}" aria-pressed="${group === key}">${label}${n === null ? '' : `<span>${n}</span>`}</button>`).join('')}</div>
    <div class="results" id="results">${results()}</div>
    <footer class="palette-foot"><span>↑↓ walk</span><span>⏎ open</span><span>⇥ next group</span><span>esc close</span></footer></div></div>`
}
actions.search = () => { state.search = { query: 'grafana', group: 'all' } }
actions.scrim = () => { state.search = null; if (location.hash === '#/search') location.hash = '#/knowledge' }
actions.group = ({ group }) => { state.search.group = group }
actions.goHit = ({ page, entry }) => {
  state.search = null
  state.marked = entry || null
  location.hash = page ? `#/knowledge/page/${page}` : '#/task/plan'
}
document.addEventListener('input', (event) => {
  if (event.target.id !== 'q') return
  state.search.query = event.target.value
  $('#results').innerHTML = results()
})

views.settings = () => {
  const panes = [['General', 'Name, anchor, company, status, icon, delete'], ['Repository', 'Folder, main branch and commit on claim'], ['Task manager', 'Where the tasks are written'], ['Checks', 'What a claim has to pass'], ['Knowledge', 'What sessions propose and what waits for you']]
  const row = (key, title, text) => `<div class="switch-row"><button class="switch" role="switch" aria-checked="${state[key]}" aria-labelledby="${key}-title" data-act="toggle" data-key="${key}"></button><div><h2 id="${key}-title">${title}</h2><p>${text}</p></div></div>`
  return projectFrame('settings', `<div class="settings">
    <nav aria-label="Project settings">${panes.map(([name, summary]) => `<a class="entry" href="#/settings" ${name === 'Knowledge' ? 'aria-current="page"' : 'data-act="say" data-say="Unchanged by this task"'}>${name}<small>${summary}</small></a>`).join('')}</nav>
    <div><div class="sheet" style="flex:none">
      ${row('proposals', 'Propose knowledge when a session finishes', 'Before it writes the wrapup, a session reads what the knowledge base already says and proposes what the task adds. You accept or reject each change.')}
      ${row('reviewWrites', 'Review what sessions write', 'Pages and components a session writes when you ask (Autoconfigure, a page request, a folder scan) wait in Waiting changes instead of being saved at once.')}
    </div></div></div>`)
}
actions.toggle = ({ key }) => { state[key] = !state[key]; toast('Saved') }

views.blueprint = () => projectFrame('blueprint', `<div class="split">
  <article class="sheet"><header class="sheet-head"><div class="grow"><h1>Blueprint</h1><div class="meta">What <span class="chip">/rk project:vega</span> hands to a session. Unchanged by this task.</div></div></header>
    <div class="sheet-body"><div class="prose-col"><div class="md">${markdown('## Vega\nThe payment service. Rust API and worker, Postgres, deployed on the `prod-eu` cluster.')}</div></div></div></article>
  <aside class="sheet" style="padding:16px 20px;gap:12px"><h2>Handed to a session</h2><p class="small muted">The blueprint, each component summary, the connections and one line per page title.</p><p class="small quiet">Page text and Where to find it entries stay out until a session reads a page.</p><a class="key sm" href="#/knowledge">Open Knowledge</a></aside>
</div>`)

/* Mock only: ?scale=few|many|monorepo&open=none|all&filter=text sets a state to look at. */
window.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(location.search)
  if (params.get('scale')) { state.scale = params.get('scale'); state.db.components = componentsOf(state.scale) }
  if (params.get('open') === 'none') state.openGroups = new Set()
  if (params.get('open') === 'all') state.openGroups = new Set(componentGroups(state.db.components).groups.map((g) => g.key))
  if (params.get('filter')) state.componentFilter = params.get('filter')
  render()
})
