const params = new URLSearchParams(location.search)
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)')
const byId = (id) => document.getElementById(id)
const scenario = byId('scenario')
const dockSetting = byId('dock-setting')
const scale = byId('scale')
const reduced = byId('reduced')
const timeline = byId('timeline')
const scroller = byId('thread-scroll')
const footer = byId('thread-footer')
const dock = byId('dock')
const dockItems = byId('dock-items')
const dockPanel = byId('dock-panel')
const notes = byId('notes')
const fullChat = byId('full-chat')
const singleLine = 'Run the focused tests next.'
const multiline = [
  'Run the focused tests next.',
  'Check the historical thread while another task is running.',
  'Then verify the continuation button with the keyboard.',
].join('\n')

const sessionPlans = {
  earlier: [
    { title: 'Build the task’s thread entries', state: 'accepted' },
    { title: 'Read the live conversation in the thread', state: 'accepted' },
  ],
  live: [
    { title: 'Exercise the thread with a live session', state: 'running' },
    { title: 'Verify the interaction at narrow widths', state: 'open' },
  ],
  history: [
    { title: 'Announce the state of every session', state: 'accepted' },
    { title: 'Open a peek from the dock status', state: 'claimed' },
    { title: 'Verify the whole change with the full suite', state: 'open' },
  ],
}

function icon(name, classes = '') {
  return `<svg class="icon ${classes}" aria-hidden="true"><use href="#glyph-${name}"/></svg>`
}

function actionPanel() {
  const commands = [
    { description: 'Run the step tests', outcome: 'Succeeded' },
    { description: '  ', outcome: 'Succeeded' },
    { outcome: 'Failed' },
  ]
  const rows = commands.map(({ description, outcome }) => {
    const label = description?.trim() || 'Shell command'
    const glyph = outcome === 'Succeeded' ? 'check' : 'close'
    return `<li class="command" data-outcome="${outcome}">
      ${icon(glyph, 'outcome-icon')}<span>${label}</span><span class="outcome">${outcome}</span>
    </li>`
  }).join('')
  return `<details class="action-fold" open>
    <summary>${icon('chevron', 'chevron')}<strong>3 actions</strong><span>1 test run, 2 commands</span></summary>
    <div class="action-panel">
      <ul class="command-list" aria-label="Commands">${rows}</ul>
      <footer><button type="button" class="key small" id="open-full-chat">Open this session’s full chat ${icon('arrow')}</button></footer>
    </div>
  </details>`
}

function row(glyph, time, content, tone = '', extra = '') {
  return `<li class="entry ${extra}" tabindex="-1">
    <span class="entry-glyph ${tone}">${icon(glyph, glyph === 'codex' ? 'provider' : '')}</span>
    <div class="entry-main">${content}</div>
    <time datetime="${time}">${time}</time>
  </li>`
}

function milestone(glyph, time, title, detail, tone) {
  return row(glyph, time, `<p class="event-title">${title}</p><p class="entry-detail">${detail}</p>`, tone)
}

function sessionDivider(time, detail) {
  return row('codex', time, `<p class="event-title">Codex · session 2</p><p class="entry-detail">${detail}</p>`, '', 'session-divider')
}

function liveTimeline() {
  return [
    sessionDivider('14:08', 'Chat session · opens step 3'),
    milestone('start', '14:08', 'Step 3 started', 'Exercise the thread with a live session', 'working'),
    row('person', '14:10', '<p class="speaker">You</p><p class="person-message">Run the step tests first. Then check the historical thread while another task is active.</p>'),
    row('actions', '14:12', actionPanel()),
    row('codex', '14:13', '<p class="speaker">Codex</p><p>The thread and composer checks passed. One command returned an error during setup. I’m checking the footer at both window widths, including the historical thread with another task still running.</p>'),
  ].join('')
}

function historicalTimeline() {
  return [
    sessionDivider('22:43', 'Chat session · opened step 3'),
    milestone('start', '22:43', 'Step 3 started', 'Announce the state of every session', 'working'),
    milestone('claim', '22:54', 'Step 3 accepted', 'The dock now identifies the session that needs attention.', 'done'),
    milestone('start', '22:59', 'Step 4 started', 'Open a peek from the dock status', 'working'),
    milestone('write', '23:08', 'Wrapup written', 'The dock can open a compact view of a live thread. The active page keeps its scroll when the peek opens or closes.', 'filed'),
    milestone('claim', '23:08', 'Step 4 claimed', '<code>feat: open a peek of the task thread from the dock status</code>', 'working'),
    milestone('chat', '23:09', 'Conversation not kept', 'This session ended before the console opened. The milestones are Rekall’s own records.'),
  ].join('')
}

function planTube(steps) {
  return `<span class="plan-tube" aria-hidden="true">${steps.map(({ state }) => `<i class="${state}"></i>`).join('')}</span>`
}

function planGroup(steps, sessionNumber, firstStep, state) {
  const items = steps.map(({ title, state }, index) => {
    const number = firstStep + index
    const glyphs = { accepted: 'check', claimed: 'claim', running: 'start', open: 'start' }
    return `<li class="plan-step" ${state === 'running' ? 'aria-current="step"' : ''}>
      <code class="step-number">${number}</code><span>${title}</span>
      <span class="visually-hidden">${state}</span>${icon(glyphs[state], state)}
    </li>`
  }).join('')
  return `<section class="plan-group">
    <h3 class="plan-group-title">${icon('codex', 'provider')} Session ${sessionNumber}<span class="provider-state">${state}</span></h3>
    <ol>${items}</ol>
  </section>`
}

function renderPlan(historical) {
  const currentSteps = historical ? sessionPlans.history : sessionPlans.live
  const steps = [...sessionPlans.earlier, ...currentSteps]
  const accepted = steps.filter(({ state }) => state === 'accepted').length
  const position = historical ? 'Step 5 of 5' : 'Step 3 of 4'
  const state = historical ? '1 to review' : 'Session 2'
  const tube = planTube(steps)
  const plan = `<h2 class="plan-title">Plan <span>${accepted} of ${steps.length} accepted</span></h2>
    ${tube}${planGroup(sessionPlans.earlier, 1, 1, 'Ended')}${planGroup(currentSteps, 2, 3, historical ? 'Ended' : 'Codex')}`
  byId('rail-plan').innerHTML = plan
  byId('strip-plan').innerHTML = plan
  byId('plan-summary').innerHTML = `${icon('codex', 'provider')}<strong>Plan</strong><span>${position}</span>${tube}<span>${state}</span>${icon('chevron', 'chevron')}`
  byId('plan-summary').setAttribute('aria-label', `Plan, ${position}, ${state}`)
  byId('plan-strip').open = false
}

function liveFooter() {
  return `<div class="lane footer-content">
    <p class="live-line"><span class="dot live" id="composer-dot" aria-hidden="true"></span>
      ${icon('codex', 'provider')} <strong>Codex</strong><span>Session 2 · Step 3 of 4</span><span id="composer-state"></span>
    </p>
    <form class="compose" id="compose">
      <div class="compose-row">
        <label class="visually-hidden" for="draft">Message to Codex</label>
        <textarea id="draft" rows="1" placeholder="Message Codex…" aria-describedby="composer-help"></textarea>
        <div class="compose-actions">
          <button class="key stop" type="button" id="stop">${icon('stop')} Stop</button>
          <button class="key primary" type="submit" id="send">${icon('send')} Send</button>
        </div>
      </div>
      <div class="composer-footnote" id="composer-help">
        <span id="message-feedback" role="status"></span>
        <span><kbd>Enter</kbd> to send <span aria-hidden="true">·</span> <kbd>Shift + Enter</kbd> for a new line</span>
      </div>
    </form>
  </div>`
}

function historicalFooter() {
  return `<div class="lane footer-content">
    <p class="live-line"><span class="dot" aria-hidden="true"></span>No session is live on this task.</p>
    <div class="continue-action">
      <button class="key primary" type="button" id="continue" aria-describedby="provider-note">Continue in a new session ${icon('arrow')}</button>
      ${icon('codex', 'provider')} <span>Codex</span>
    </div>
    <p class="provider-note" id="provider-note">The next open step is planned on Codex.</p>
    <span class="visually-hidden" role="status" id="continue-feedback"></span>
  </div>`
}

function renderFixture() {
  const historical = scenario.value === 'history'
  const task = historical ? 'RV-280' : 'RV-282'
  const title = historical ? 'Improve the iteration with the model' : 'Improve new message interaction model'
  byId('task-title').textContent = title
  byId('task-anchor').textContent = `task:${task}`
  byId('locator-anchor').textContent = `task:${task}`
  byId('task-meta').textContent = historical ? 'Conversation history' : 'Codex chat'
  byId('task-tab').innerHTML = `${icon('chat')}<code>${task}</code><span class="tab-title">${title}</span>`
  renderPlan(historical)
  timeline.innerHTML = historical ? historicalTimeline() : liveTimeline()
  footer.innerHTML = historical ? historicalFooter() : liveFooter()
  if (historical) {
    byId('continue').addEventListener('click', continueSession)
  } else {
    bindComposer()
    byId('open-full-chat').addEventListener('click', openFullChat)
  }
  renderDock()
  scroller.scrollTop = 0
  if (byId('plan-strip').offsetWidth) showNarrowFixture(historical)
}

function showNarrowFixture(historical) {
  if (historical) {
    scroller.scrollTop = scroller.scrollHeight
    return
  }
  const summary = timeline.querySelector('.action-fold summary')
  const top = summary.getBoundingClientRect().top - scroller.getBoundingClientRect().top
  scroller.scrollTop = top - parseFloat(getComputedStyle(scroller).paddingTop)
}

function openFullChat(event) {
  const opener = event.currentTarget
  const scrollBefore = scroller.scrollTop
  fullChat.addEventListener('close', () => {
    scroller.scrollTop = scrollBefore
    opener.focus({ preventScroll: true })
  }, { once: true })
  fullChat.showModal()
}

function continueSession() {
  const message = 'Codex session requested in the preview.'
  byId('provider-note').textContent = message
  byId('continue-feedback').textContent = message
}

function sizeDraft(draft) {
  const styles = getComputedStyle(draft)
  const insets = draft.offsetHeight - draft.clientHeight
  const maximum = parseFloat(styles.lineHeight) * 8 + parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom) + insets
  draft.style.overflowY = 'hidden'
  draft.style.height = 'var(--control)'
  const needed = Math.max(draft.offsetHeight, draft.scrollHeight + insets)
  draft.style.height = `${Math.min(needed, maximum)}px`
  draft.style.overflowY = needed > maximum ? 'auto' : 'hidden'
  byId('send').disabled = draft.value.trim() === ''
}

function setComposerState(working, feedback) {
  byId('compose').dataset.working = String(working)
  byId('composer-state').textContent = working ? '· Working' : '· Idle'
  byId('composer-state').classList.toggle('working', working)
  byId('composer-dot').classList.toggle('live', working)
  byId('stop').hidden = !working
  byId('message-feedback').textContent = feedback
}

function submitDraft(event) {
  event.preventDefault()
  const draft = byId('draft')
  const message = draft.value.trim()
  if (!message) return

  const queued = byId('compose').dataset.working === 'true'
  if (!queued) {
    timeline.insertAdjacentHTML('beforeend', row('person', '14:14', '<p class="speaker">You</p><p class="person-message"></p>'))
    timeline.lastElementChild.querySelector('.person-message').textContent = message
    scroller.scrollTop = scroller.scrollHeight
  }
  setComposerState(true, queued ? 'Message queued for after this turn.' : 'Message sent to Codex.')
  draft.value = ''
  sizeDraft(draft)
  draft.focus()
}

function bindComposer() {
  const draft = byId('draft')
  const working = scenario.value !== 'idle'
  draft.value = scenario.value === 'multiline' ? multiline : singleLine
  setComposerState(working, working ? 'Replies sent now are queued for after this turn.' : '')
  sizeDraft(draft)
  draft.addEventListener('input', () => sizeDraft(draft))
  draft.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return
    event.preventDefault()
    byId('compose').requestSubmit()
  })
  byId('compose').addEventListener('submit', submitDraft)
  byId('stop').addEventListener('click', () => {
    setComposerState(false, 'Turn stopped.')
    sizeDraft(draft)
    draft.focus()
  })
}

function dockSession(task, title, state) {
  const active = state === 'Working'
  return `<button class="dock-key session-key" type="button" aria-expanded="false" aria-controls="dock-panel" data-panel="${task}">
    <span class="session-mark">${icon('codex', 'provider')}<span class="dot ${active ? 'live' : ''}" aria-hidden="true"></span></span>
    <span class="session-label">
      <span class="capsule-state"><code>${task}</code> <strong class="${active ? 'working' : ''}">${state}</strong></span>
      <span class="capsule-title">${title}</span>
    </span>
    ${icon('chevron', 'chevron')}
  </button>`
}

function renderDock() {
  closeDock()
  const chosen = dockSetting.value
  const count = chosen === 'auto' ? (scenario.value === 'history' ? 'two' : 'one') : chosen
  dock.hidden = count === 'none'
  if (dock.hidden) return

  const progress = `<button class="dock-key" type="button" aria-expanded="false" aria-controls="dock-panel" data-panel="progress">
    ${icon('start', 'progress-icon')}<strong>1 in progress</strong>
  </button>`
  const current = dockSession('RV-281', 'Session and Run queue settings and install', 'Working')
  const extra = dockSession('RV-279', 'Redesign the plan view', 'Idle')
  dockItems.innerHTML = progress + (count === 'one' ? '' : current) + (count === 'three' ? extra : '')
}

function closeDock(restoreFocus = false) {
  const openButton = dockItems.querySelector('[aria-expanded="true"]')
  openButton?.setAttribute('aria-expanded', 'false')
  dockPanel.hidden = true
  if (restoreFocus) openButton?.focus()
}

function toggleDock(button) {
  const wasOpen = button.getAttribute('aria-expanded') === 'true'
  closeDock()
  if (wasOpen) return

  const title = {
    progress: 'In progress',
    'RV-281': 'Session and Run queue settings and install',
    'RV-279': 'Redesign the plan view',
  }[button.dataset.panel]
  const detail = {
    progress: 'RV-281 · Session and Run queue settings and install',
    'RV-281': 'RV-281 · Codex is working.',
    'RV-279': 'RV-279 · Codex is idle.',
  }[button.dataset.panel]
  button.setAttribute('aria-expanded', 'true')
  dockPanel.innerHTML = `<header><h2 id="panel-title">${title}</h2><button class="key small" type="button">Close</button></header><p>${detail}</p>`
  dockPanel.hidden = false
  const close = dockPanel.querySelector('button')
  close.addEventListener('click', () => closeDock(true))
  close.focus()
}

function walkThread(event) {
  if (event.metaKey || event.ctrlKey || event.altKey || !['j', 'k'].includes(event.key)) return
  const entries = Array.from(timeline.children)
  const current = entries.findIndex((entry) => entry.contains(document.activeElement))
  const next = event.key === 'j' ? Math.min(entries.length - 1, current + 1) : Math.max(0, current === -1 ? entries.length - 1 : current - 1)
  event.preventDefault()
  entries[next]?.focus({ preventScroll: true })
  entries[next]?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
}

function syncAppearance() {
  document.documentElement.dataset.scale = scale.value
  document.documentElement.dataset.motion = reduced.checked ? 'reduced' : 'full'
  const draft = byId('draft')
  if (draft) sizeDraft(draft)
}

function initialize() {
  scenario.value = ['live', 'multiline', 'idle', 'history'].includes(params.get('scenario')) ? params.get('scenario') : 'live'
  dockSetting.value = ['one', 'two', 'three', 'none'].includes(params.get('dock')) ? params.get('dock') : 'auto'
  scale.value = params.get('scale') === '125' ? '125' : '100'
  reduced.checked = params.get('motion') === 'reduced' || systemMotion.matches
  syncAppearance()
  renderFixture()

  scenario.addEventListener('change', renderFixture)
  dockSetting.addEventListener('change', renderDock)
  scale.addEventListener('change', syncAppearance)
  reduced.addEventListener('change', syncAppearance)
  systemMotion.addEventListener('change', () => {
    reduced.checked = systemMotion.matches
    syncAppearance()
  })
  byId('open-notes').addEventListener('click', () => notes.showModal())
  scroller.addEventListener('keydown', walkThread)
  dockItems.addEventListener('click', (event) => {
    const button = event.target.closest('[data-panel]')
    if (button) toggleDock(button)
  })
  document.addEventListener('click', (event) => {
    if (!dock.contains(event.target) && !dockPanel.hidden) closeDock()
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !dockPanel.hidden) closeDock(true)
    if (event.key === 'Escape' && byId('plan-strip').open) {
      byId('plan-strip').open = false
      byId('plan-summary').focus()
    }
  })
  new ResizeObserver(() => {
    const draft = byId('draft')
    if (draft) sizeDraft(draft)
  }).observe(footer.parentElement)
  document.fonts.ready.then(() => {
    const draft = byId('draft')
    if (draft) sizeDraft(draft)
  })
}

initialize()
