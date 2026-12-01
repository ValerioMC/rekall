/* Restructure runs: a session's restructure is applied on trial, looked through, then kept or reverted, all of it or one change at a time. */
const ORDER = ['r1', 'r3', 'r6', 'r4', 'r5', 'r2']
const REVERTS = { r1: ['r2'], r3: ['r2'], r6: ['r4'] }
const APPLIES = { r2: ['r1', 'r3'], r4: ['r6'] }
const LIVE = ['applied', 'kept']
const STATUS = { waiting: ['progress', 'Waiting'], applied: ['trial', 'On trial'], kept: ['done', 'Kept'], reverted: ['', 'Reverted'], rejected: ['', 'Rejected'] }

const runOf = () => state.db.run
const runChanges = () => runOf()?.changes || []
const runChange = (id) => runChanges().find((c) => c.id === id)
const countOf = (status) => runChanges().filter((c) => c.status === status).length
const runWaiting = () => countOf('waiting')
const waitingCount = () => pending().length + runWaiting()
const trialCount = () => countOf('applied')
const edited = (c) => c.kind === 'rewrite' && LIVE.includes(c.status) && pageById(c.page)?.body !== c.after
const landsOn = (c) => (c.kind === 'rewrite' ? c.page : c.kind === 'move-entry' ? c.toPage : c.kind === 'add-entry' ? c.entry.page : null)

function seedRun(db) {
  const deployment = db.pages.find((p) => p.id === 'deployment').body
  const setup = db.pages.find((p) => p.id === 'setup').body
  const contributing = db.pages.find((p) => p.id === 'contributing').body
  const staging = `## First install on staging
1. Create the namespace \`payments-staging\`.
2. Apply the manifests in \`ops/k8s/staging\`.
3. Seed the test merchants with \`make seed-staging\`.`
  db.run = {
    id: 'run-1201', title: 'Restructure of 1 Dec', when: '1 Dec, 14:02', age: '20 minutes ago', appliedAge: null, latest: true,
    changes: [
      { id: 'r1', kind: 'rewrite', verb: 'Rewrite page', title: 'Deployment', page: 'deployment', status: 'waiting',
        reason: 'Install on staging and Setup both tell how staging is installed. Deployment is where a reader looks, so it keeps the steps and the other two stop repeating them.',
        before: deployment, after: `${deployment}\n\n${staging}\n\nStaging has run since 12 October: reinstall only when the cluster is rebuilt.` },
      { id: 'r2', kind: 'remove', verb: 'Remove page', title: 'Install on staging', page: 'staging', status: 'waiting',
        reason: 'Its steps now live in Deployment and its one entry moves there too. Nothing else links to it.', before: db.pages.find((p) => p.id === 'staging').body, movedTo: 'Deployment' },
      { id: 'r3', kind: 'move-entry', verb: 'Move entry', title: 'Staging cluster', entry: 'e7', from: 'staging', toPage: 'deployment', status: 'waiting',
        reason: 'The entry says where staging runs, so it sits with the staging steps.' },
      { id: 'r4', kind: 'rewrite', verb: 'Rewrite page', title: 'Setup', page: 'setup', status: 'waiting',
        reason: 'The first-install steps are told in Deployment now, and the metrics address is an entry instead of a sentence.',
        before: setup, after: `## Run it locally
1. \`make up\` starts Postgres and the broker.
2. \`cargo run -p payments-api\` starts the API on port 8080.

Local metrics are listed under Where to find it.

## Staging
How staging is installed is in [[page:Deployment]].` },
      { id: 'r5', kind: 'rewrite', verb: 'Rewrite page', title: 'Contributing', page: 'contributing', status: 'waiting',
        reason: 'Contributing says how a branch merges but not how it ships. The release steps are in Deployment.',
        before: contributing, after: `${contributing}\n\n## Releases\nTag \`v*\` on \`main\`. How a release goes out is in [[page:Deployment]].` },
      { id: 'r6', kind: 'add-entry', verb: 'New entry', title: 'Local metrics', status: 'waiting',
        reason: 'The address was buried in the prose of Setup.',
        entry: { id: 'e-metrics', page: 'setup', name: 'Local metrics', address: 'http://localhost:8080/metrics', env: 'local', note: 'Prometheus format', connection: '', source: '' } }
    ]
  }
  db.pastRun = {
    id: 'run-1124', title: 'Restructure of 24 Nov', when: '24 Nov, 09:40', age: '7 days ago', appliedAge: '7 days ago', latest: false,
    changes: [
      { id: 'p1', kind: 'rewrite', verb: 'Rewrite page', title: 'Monitoring', status: 'kept', reason: 'The page said nothing was exported yet, but the metrics shipped.',
        before: '## What is watched\nNothing yet. Metrics are planned with the next release.', after: '## What is watched\n`payments-api` exports Prometheus metrics on `/metrics`.' },
      { id: 'p2', kind: 'move-entry', verb: 'Move entry', title: 'Production cluster', status: 'kept', reason: 'It is where the API is deployed, not how to set it up.', from: 'Setup', to: 'Deployment' },
      { id: 'p3', kind: 'remove', verb: 'Remove page', title: 'Old runbook', status: 'kept', reason: 'Replaced by docs/runbooks/payments.md, listed under Monitoring.', before: '## Restart\nRestart the pod and watch the logs.' }
    ]
  }
}

/* Writing to the knowledge base, the way an accepted change does, so each replaced text is kept as a version. */
const stamp = () => runOf().title.replace('Restructure of ', 'restructure of ')
function writeApply(c) {
  const db = state.db
  if (c.kind === 'rewrite') {
    const page = pageById(c.page)
    keep(page, snapshotOf(page, `Replaced by the ${stamp()}`))
    Object.assign(page, { body: c.after, edited: 'just now, restructure' })
  } else if (c.kind === 'remove') {
    const page = pageById(c.page)
    c.removed = { page, entries: entriesOf(page.id) }
    db.pages = db.pages.filter((p) => p.id !== c.page)
    db.entries = db.entries.filter((e) => e.page !== c.page)
  } else if (c.kind === 'move-entry') entryById(c.entry).page = c.toPage
  else db.entries.push({ ...c.entry })
}
function writeRevert(c) {
  const db = state.db
  if (c.kind === 'rewrite') {
    const page = pageById(c.page)
    keep(page, snapshotOf(page, 'Replaced by a revert of the restructure'))
    Object.assign(page, { body: c.before, edited: 'just now, reverted' })
  } else if (c.kind === 'remove') {
    db.pages.push(c.removed.page)
    db.entries.push(...c.removed.entries)
  } else if (c.kind === 'move-entry') entryById(c.entry).page = c.from
  else db.entries = db.entries.filter((e) => e.id !== c.entry.id)
}

function closure(map, id, eligible) {
  const found = new Set()
  const visit = (next) => { if (found.has(next) || !eligible(runChange(next))) return; found.add(next); (map[next] || []).forEach(visit) }
  visit(id)
  return ORDER.filter((next) => found.has(next))
}
const applyOrder = (ids) => ids
const revertOrder = (ids) => [...ids].reverse()
const revertSet = (id) => closure(REVERTS, id, (c) => LIVE.includes(c.status))
const applySet = (id) => closure(APPLIES, id, (c) => ['waiting', 'reverted'].includes(c.status))
const REMOVAL_LAST = (ids) => [...ids.filter((id) => runChange(id).kind !== 'remove'), ...ids.filter((id) => runChange(id).kind === 'remove')]

function applyIds(ids) { REMOVAL_LAST(applyOrder(ids)).forEach((id) => { const c = runChange(id); writeApply(c); c.status = 'applied' }) }
function revertIds(ids) { revertOrder(REMOVAL_LAST(ids)).forEach((id) => { const c = runChange(id); writeRevert(c); c.status = 'reverted' }) }
const keepIds = (ids) => ids.forEach((id) => { runChange(id).status = 'kept' })

function setRunState(value) {
  state.db = window.seed()
  seedRun(state.db)
  state.runState = value
  state.openRow = null
  if (value === 'waiting') return
  applyIds(ORDER)
  runOf().appliedAge = '40 minutes ago'
  const contributing = pageById('contributing')
  contributing.body += '\n\nRelease notes go in the pull request description.'
  contributing.edited = '12 minutes ago, by you'
  if (value === 'partial') { keepIds(['r1', 'r2', 'r3']); revertIds(['r5']) }
  if (value === 'kept') keepIds(ORDER)
  if (value === 'reverted') revertIds(ORDER)
}

/* the state of a run, from its changes */
function runStatus(run) {
  const list = run.changes
  const count = (status) => list.filter((c) => c.status === status).length
  if (count('waiting')) return ['progress', 'Waiting']
  if (count('applied')) return ['trial', 'On trial']
  if (count('kept') === list.length) return ['done', 'Kept']
  if (count('reverted') === list.length) return ['', 'Reverted']
  return ['done', 'Partly kept']
}
const pillOf = ([cls, label]) => `<span class="pill ${cls}">${label}</span>`

/* rail and page marks */
const trialPill = () => (trialCount() ? '<span class="pill trial sm" title="A restructure is applied and waits for you to keep or revert it">trial</span>' : '')
const trialMark = (pageId) => (runChanges().some((c) => c.status === 'applied' && landsOn(c) === pageId) ? `<span class="trial-mark" title="Changed by a restructure that is on trial">${icon('history', 12)}</span>` : '')

function runNotice(pageId) {
  const c = runChanges().find((change) => LIVE.includes(change.status) && landsOn(change) === pageId)
  if (!c) return ''
  const trial = c.status === 'applied'
  const closureSize = revertSet(c.id).length
  const needsAsk = closureSize > 1 || edited(c)
  return `<div class="notice trial-notice">${icon('history')}<span class="grow">The restructure of ${runOf().when.replace(/, .*/, '')} ${c.kind === 'rewrite' ? 'rewrote this page' : c.kind === 'move-entry' ? `moved ${esc(c.title)} here` : `added ${esc(c.title)} here`}, ${trial ? 'still on trial' : 'and you kept it'}.${edited(c) ? ' You edited it since.' : ''}</span>
    <a class="key sm ghost" href="#/knowledge/changes/restructures/${runOf().id}" data-act="openRow" data-id="${c.id}">See the change</a>
    ${trial ? `<button class="key sm" data-act="keepRow" data-id="${c.id}">Keep</button>` : ''}
    <button class="key sm" data-act="${needsAsk ? 'askRevert' : 'revertRow'}" data-id="${c.id}">Revert</button></div>`
}

/* Waiting tab: the proposed restructure is one card, applied in one key */
function runGroup() {
  const n = runWaiting()
  if (!n) return ''
  return `<article class="change run-group">
    <div class="change-top">
      <span class="verb">${icon('merge')} Restructure</span>
      <div style="min-width:0"><span class="change-title">${n} changes from one session</span>
        <div class="change-meta"><span>from Restructure</span><span class="quiet">${runOf().age}</span></div>
        <p class="small muted" style="margin-top:6px;max-width:75ch">Merges Install on staging into Deployment, moves its entry, drops what Setup repeats and files an address as an entry. Apply them to see the result. You can revert all of it, or one change at a time.</p></div>
      <div class="change-keys"><a class="key ghost" href="#/knowledge/changes/restructures/${runOf().id}">Look at the ${n}</a><button class="key" data-act="applyRun">Apply all ${n}</button></div>
    </div></article>`
}

function changesView() {
  const tab = state.route[2] === 'restructures' ? 'restructures' : 'waiting'
  const runs = [runOf(), state.db.pastRun].filter(Boolean)
  return `<section class="changes changes-shell" aria-label="Changes">
    <header class="changes-head"><h1>Changes</h1></header>
    <nav class="tabs sub" aria-label="Changes">
      <a href="#/knowledge/changes" ${tab === 'waiting' ? 'aria-current="page"' : ''}>Waiting<span class="count">${waitingCount()}</span></a>
      <a href="#/knowledge/changes/restructures" ${tab === 'restructures' ? 'aria-current="page"' : ''}>Restructures<span class="n">${runs.length}</span>${trialCount() ? '<span class="pill trial sm">On trial</span>' : ''}</a>
    </nav>
    ${tab === 'waiting' ? waitingView() : restructuresView(runs)}
  </section>`
}

function restructuresView(runs) {
  if (!runs.length) return '<div class="sheet"><div class="blank">No restructure yet. A session proposes merges, moves and removals, and what you apply stays here to keep or revert.</div></div>'
  const picked = runs.find((run) => run.id === state.route[3]) || runs[0]
  return `<div class="sheet"><div class="sheet-body" data-keep="runs"><div class="history">
    <ol class="versions" aria-label="Restructures">${runs.map((run) => `<li><a class="entry" href="#/knowledge/changes/restructures/${run.id}" ${run === picked ? 'aria-current="page"' : ''}>
      <span class="grow"><b>${run.title}</b><small>${run.changes.length} changes · ${run.appliedAge ? `applied ${run.appliedAge}` : `proposed ${run.age}`}</small></span>${pillOf(runStatus(run))}</a></li>`).join('')}</ol>
    <div class="version run">${runDetail(picked)}</div></div></div></div>`
}

function runKeys(run) {
  const trial = run.changes.filter((c) => c.status === 'applied').length
  const waiting = run.changes.filter((c) => c.status === 'waiting').length
  const live = run.changes.filter((c) => LIVE.includes(c.status)).length
  const reverted = run.changes.filter((c) => c.status === 'reverted').length
  if (!run.latest) return ''
  if (waiting) return `<button class="key ghost" data-act="rejectRun">Reject all ${waiting}</button><button class="key primary" data-act="applyRun">Apply all ${waiting}</button>`
  if (state.confirm === 'rev-all') return ''
  const keys = []
  if (live) keys.push(`<button class="key ${trial ? 'ghost' : ''}" data-act="askRevertAll">Revert${live > 1 ? ` all ${live}` : ''}</button>`)
  if (trial) keys.push(`<button class="key primary" data-act="keepAll">Keep all ${trial}</button>`)
  if (!live && reverted) keys.push(`<button class="key" data-act="reapplyAll">Apply all ${reverted} again</button>`)
  return keys.join('')
}

function runDetail(run) {
  const n = run.changes.length
  const tally = [['applied', 'on trial'], ['kept', 'kept'], ['reverted', 'reverted'], ['rejected', 'rejected'], ['waiting', 'waiting']]
    .map(([status, label]) => [run.changes.filter((c) => c.status === status).length, label]).filter(([count]) => count)
  const trial = run.changes.filter((c) => c.status === 'applied').length
  const live = run.changes.filter((c) => LIVE.includes(c.status))
  const askAll = state.confirm === 'rev-all'
  const editedNow = live.filter(edited)
  return `<header class="run-top">
      <div class="grow"><h1>${run.title}</h1>
        <div class="meta">${pillOf(runStatus(run))}<span>${n} changes</span>${run.appliedAge ? `<span>applied ${run.appliedAge}</span>` : `<span>proposed ${run.age}</span>`}${tally.length > 1 ? `<span>${tally.map(([count, label]) => `${count} ${label}`).join(' · ')}</span>` : ''}</div></div>
      <div class="run-keys">${runKeys(run)}</div></header>
    ${askAll ? `<div class="confirm run-confirm"><span class="grow">Revert ${live.length === 1 ? 'the change' : `all ${live.length} changes`} still applied? The pages go back to how they were at ${run.when.replace(/.*, /, '')}.${editedNow.length ? ` Your edit to <b>${editedNow.map((c) => esc(c.title)).join(', ')}</b> is replaced.` : ''} What each page says now stays in its History, so nothing is lost.</span><button class="key sm ghost" data-act="cancelForm">Cancel</button><button class="key sm danger" data-act="revertAll">Revert ${live.length}</button></div>` : ''}
    ${trial ? `<p class="trialbar">${icon('history')}<span><b>${trial === n ? 'Applied, not final.' : `${trial} still on trial.`}</b> Look through the pages it changed, then keep what reads well and revert the rest. Reverting puts back the text from before.</span></p>` : ''}
    ${run.latest ? '' : '<p class="trialbar quietbar"><span>Only the latest restructure can be reverted here. Each page\'s History goes back further.</span></p>'}
    <div class="run-rows">${run.changes.map((c) => runRow(c, run)).join('')}</div>`
}

function togetherNote(c) {
  const NOUN = { rewrite: 'the rewrite of', remove: 'the removal of', 'move-entry': 'the move of', 'add-entry': 'the new entry' }
  const names = (ids) => ids.map((id) => `${NOUN[runChange(id).kind]} ${esc(runChange(id).title)}`).join(' and ')
  if (['applied', 'kept'].includes(c.status) && REVERTS[c.id]) {
    const also = REVERTS[c.id].filter((id) => LIVE.includes(runChange(id).status))
    return also.length ? `<span class="quiet">Reverting it also reverts ${names(also)}</span>` : ''
  }
  if (['waiting', 'reverted'].includes(c.status) && APPLIES[c.id]) {
    const also = APPLIES[c.id].filter((id) => ['waiting', 'reverted'].includes(runChange(id).status))
    return also.length ? `<span class="quiet">Applying it also applies ${names(also)}</span>` : ''
  }
  return ''
}

function rowKeys(c, run) {
  if (!run.latest) return `<button class="key ghost" data-act="openRow" data-id="${c.id}">Compare</button>`
  const compare = `<button class="key ghost" data-act="openRow" data-id="${c.id}">${state.openRow === c.id ? 'Close' : 'Compare'}</button>`
  if (c.status === 'waiting') return `${compare}<button class="key ghost" data-act="rejectRow" data-id="${c.id}">Reject</button><button class="key" data-act="applyRow" data-id="${c.id}">Apply</button>`
  if (c.status === 'applied') return `${compare}<button class="key ghost" data-act="${needsAsk(c) ? 'askRevert' : 'revertRow'}" data-id="${c.id}">Revert</button><button class="key" data-act="keepRow" data-id="${c.id}">Keep</button>`
  if (c.status === 'kept') return `${compare}<button class="key ghost" data-act="${needsAsk(c) ? 'askRevert' : 'revertRow'}" data-id="${c.id}">Revert</button>`
  if (c.status === 'reverted') return `${compare}<button class="key" data-act="reapplyRow" data-id="${c.id}">Apply again</button>`
  return compare
}
const needsAsk = (c) => revertSet(c.id).length > 1 || edited(c)

function rowConfirm(c) {
  if (state.confirm !== `rev-${c.id}`) return ''
  const ids = revertSet(c.id)
  const others = ids.filter((id) => id !== c.id).map(runChange)
  const parts = []
  if (others.length) parts.push(`Reverting <b>${esc(c.title)}</b> also reverts ${others.map((o) => `<b>${({ rewrite: 'the rewrite of', remove: 'the removal of', 'move-entry': 'the move of', 'add-entry': 'the new entry' })[o.kind]} ${esc(o.title)}</b>`).join(' and ')}: ${c.kind === 'rewrite' ? 'its text moved here' : 'it needs what moved'}.`)
  else parts.push(`Revert <b>${esc(c.title)}</b>?`)
  if (edited(c)) parts.push(`You edited ${esc(c.title)} since, and that edit is replaced.`)
  parts.push('What the page says now stays in its History.')
  return `<div class="confirm"><span class="grow">${parts.join(' ')}</span><button class="key sm ghost" data-act="cancelForm">Cancel</button><button class="key sm danger" data-act="revertRow" data-id="${c.id}">Revert ${ids.length === 1 ? 'this change' : `${ids.length} changes`}</button></div>`
}

function compareTexts(left, right, leftTitle, rightTitle) {
  const rows = diff(left, right)
  return `<div class="compare two">
      <section><h3>${leftTitle}</h3>${rows.map(([kind, was]) => line(kind === 'removed' ? 'removed' : '', was)).join('')}</section>
      <section><h3>${rightTitle}</h3>${rows.map(([kind, , is]) => line(kind === 'added' ? 'added' : '', is)).join('')}</section></div>
    <div class="compare one unified"><section><h3>${leftTitle} → ${rightTitle}. Removed lines are marked −, added lines +</h3>${rows.map(([kind, was, is]) => line(kind === 'same' ? '' : kind, `${kind === 'removed' ? '− ' : kind === 'added' ? '+ ' : '  '}${was ?? is}`)).join('')}</section></div>`
}

function rowBody(c, run) {
  const live = LIVE.includes(c.status)
  const [leftTitle, rightTitle] = live ? ['Before the restructure', 'Now'] : ['Now', 'If applied']
  let detail = ''
  if (c.kind === 'rewrite') {
    const now = pageById(c.page)?.body ?? c.after
    detail = run.latest ? compareTexts(live ? c.before : now, live ? now : c.after, leftTitle, rightTitle) : compareTexts(c.before, c.after, 'Before the restructure', 'After')
    if (edited(c)) detail += `<p class="also">Now includes your edit of ${pageById(c.page).edited}.</p>`
  } else if (c.kind === 'remove') {
    detail = block(live || !run.latest ? 'Page that was removed' : 'Page that would be removed', 'removed', c.before) + (c.movedTo ? `<p class="also">Its steps are in <b>${c.movedTo}</b> after the rewrite, and its entry moves there.</p>` : '')
  } else if (c.kind === 'move-entry') {
    const e = c.entry ? entryById(c.entry) : null
    detail = facts('Entry', [['Name', esc(c.title)], ...(e ? [['Address', `<span class="mono caption">${esc(e.address)}</span>`]] : []), ['From page', esc(c.from === 'staging' ? 'Install on staging' : c.from)], ['To page', esc(c.toPage ? pageById(c.toPage).title : c.to)]])
  } else {
    const e = c.entry
    detail = facts('Entry', [['Page', esc(pageById(e.page).title)], ['Name', esc(e.name)], ['Address', `<span class="mono caption">${esc(e.address)}</span>`], ['Environment', e.env], ['Note', esc(e.note)]])
  }
  return `<div class="change-body"><p class="reason">${esc(c.reason)}</p>${detail}</div>`
}

function runRow(c, run) {
  const open = state.openRow === c.id
  const together = run.latest ? togetherNote(c) : ''
  return `<article class="change ${open ? 'open' : ''} ${c.status}" id="row-${c.id}">
    <div class="change-top">
      <span class="verb">${icon(c.kind === 'move-entry' || c.kind === 'add-entry' ? 'pin' : 'page')} ${c.verb}</span>
      <div style="min-width:0"><button class="change-title" data-act="openRow" data-id="${c.id}" aria-expanded="${open}">${esc(c.title)}</button>
        <div class="change-meta">${pillOf(STATUS[c.status])}${edited(c) ? '<span class="pill warn">Edited since</span>' : ''}${together}</div>
        ${open ? '' : `<p class="small muted cut" style="margin-top:4px">${esc(c.reason)}</p>`}</div>
      <div class="change-keys">${rowKeys(c, run)}</div>
    </div>
    ${rowConfirm(c)}
    ${open ? rowBody(c, run) : ''}
  </article>`
}

/* actions */
actions.applyRun = () => {
  applyIds(ORDER.filter((id) => runChange(id).status === 'waiting'))
  runOf().appliedAge = 'just now'
  state.openRow = null
  location.hash = `#/knowledge/changes/restructures/${runOf().id}`
  toast(`${runChanges().length} changes applied. Look through the pages, then keep or revert them.`)
}
actions.rejectRun = () => { runChanges().filter((c) => c.status === 'waiting').forEach((c) => { c.status = 'rejected' }); toast('Restructure rejected, nothing changed') }
actions.applyRow = ({ id }) => { const ids = applySet(id); applyIds(ids); runOf().appliedAge ||= 'just now'; toast(`${ids.length === 1 ? runChange(id).title : `${ids.length} changes`} applied`) }
actions.rejectRow = ({ id }) => {
  const ids = closure(REVERTS, id, (c) => c.status === 'waiting')
  ids.forEach((next) => { runChange(next).status = 'rejected' })
  toast(`${ids.length === 1 ? runChange(id).title : `${ids.length} changes`} rejected, nothing changed`)
}
actions.keepRow = ({ id }) => { keepIds([id]); toast(`${runChange(id).title} kept`) }
actions.keepAll = () => { const ids = ORDER.filter((id) => runChange(id).status === 'applied'); keepIds(ids); toast(`${ids.length} changes kept`) }
actions.askRevert = ({ id }) => {
  state.carry = `rev-${id}`
  state.confirm = state.carry
  state.openRow = null
  location.hash = `#/knowledge/changes/restructures/${runOf().id}`
}
actions.revertRow = ({ id }) => {
  const ids = revertSet(id)
  revertIds(ids)
  state.confirm = null
  toast(`${ids.length === 1 ? runChange(id).title : `${ids.length} changes`} reverted. The text it replaced is in each page's History.`)
}
actions.askRevertAll = () => { state.confirm = 'rev-all' }
actions.revertAll = () => {
  const ids = ORDER.filter((id) => LIVE.includes(runChange(id).status))
  revertIds(ids)
  state.confirm = null
  toast(`Restructure reverted: ${ids.length} changes put back. Nothing is lost, each page keeps the text it had in its History.`)
}
actions.reapplyRow = ({ id }) => { const ids = applySet(id); applyIds(ids); toast(`${ids.length === 1 ? runChange(id).title : `${ids.length} changes`} applied again`) }
actions.reapplyAll = () => { const ids = ORDER.filter((id) => runChange(id).status === 'reverted'); applyIds(ids); toast(`${ids.length} changes applied again`) }
actions.openRow = ({ id }) => { state.openRow = state.openRow === id ? null : id }

const baseHarness = actions.harness
actions.harness = (data) => {
  if (data.key === 'runState') { setRunState(data.value); location.hash = '#/knowledge/changes/restructures'; return }
  baseHarness(data)
  if (data.key === 'dataset') { if (data.value === 'empty') state.db.run = null; else setRunState(state.runState) }
}
const baseReset = actions.reset
actions.reset = () => { baseReset(); setRunState('trial') }

const baseRoute = readRoute
readRoute = () => { baseRoute(); if (state.carry) { state.confirm = state.carry; state.carry = null } }
state.openRow = null
setRunState('trial')
