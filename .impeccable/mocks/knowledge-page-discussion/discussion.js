'use strict';

const glyphs = {
  menu: 'M2 4h12M2 8h12M2 12h12',
  folder: 'M2 4h5l2 2h5v7H2z',
  chevron: 'm4 6 4 4 4-4',
  page: 'M4 2h5l3 3v9H4zM9 2v3h3',
  pin: 'M8 14s4-4 4-7a4 4 0 0 0-8 0c0 3 4 7 4 7zM8 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  changes: 'M2 6h7M5.5 2.5v7M8 12h6',
  discuss: 'M13.5 3H2.5v8h2.75v2.5L9 11h4.5zM5 6.5h6M5 8.5h4',
  close: 'm4 4 8 8m0-8-8 8',
  back: 'm7 4-4 4 4 4M3 8h10',
  arrow: 'M3 8h10m-4-4 4 4-4 4',
  external: 'M7 3H3v10h10V9M9 3h4v4M7 9l6-6',
  check: 'm3 8 3 3 7-7',
  warning: 'M8 2 1.5 13h13zM8 6v3m0 1.5v.5',
  claude: 'M8 1.5v13M1.5 8h13M3.3 3.3l9.4 9.4m0-9.4-9.4 9.4M5.4 2l5.2 12M2 5.4l12 5.2m0-5.2-12 5.2M10.6 2 5.4 14',
  codex: 'M5 2h6l3 3v6l-3 3H5l-3-3V5zM5 6l2 2-2 2m4 0h2'
};

const release = {
  id: '472074d4-b345-47e8-90fb-317f99cf1dba',
  title: 'Deploying to prod-eu',
  area: 'Operations',
  intro: 'Deploy the API from the release branch.',
  deploy: 'Run <code>./release deploy prod-eu</code>.',
  rollback: 'Confirm that the last healthy release is available for rollback.',
  watch: 'Watch the API error rate for five minutes.'
};

const waitingAddId = '549d5647-698e-430e-8baa-bd4dde76621a';
const proposedRewriteId = '52906f41-ffa5-4e31-b068-f943f224c001';
const entryId = 'b7be8fac-2d60-4bec-97de-98e3e937b895';
const submitMessage = 'Submit the revision for review.';
const scenarios = ['saved', 'waiting', 'stale', 'busy'];

const ui = Object.fromEntries(
  ['workspace', 'record', 'session', 'changes-nav', 'page-links', 'rail-count', 'tab-count',
    'dock-key', 'dock-label', 'dock-list', 'provider-key', 'provider-name', 'provider-mark', 'providers',
    'conflict', 'conflict-description', 'open-existing', 'retry', 'announcement'].map(id => [id, document.getElementById(id)])
);

const state = {
  scenario: 'saved',
  provider: 'Claude Code',
  session: null,
  sessionOpen: false,
  destination: '',
  waiting: null,
  waitingEntry: true,
  pagePublished: true,
  acceptedRevision: false,
  newerSource: false,
  launchTarget: null,
  conflictTrigger: null
};

function icon(name) {
  return `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name]}"/></svg>`;
}

function text(value) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function providerIcon(provider) {
  const name = provider === 'Codex' ? 'codex' : 'claude';
  return `<span class="provider-mark ${name}">${icon(name)}</span>`;
}

function waitingRelease() {
  return {
    id: waitingAddId,
    verb: 'New page',
    reason: 'Record the prod-eu release procedure from the deployment task.',
    revised: false
  };
}

function targetOfDestination() {
  if (state.destination === `page/${release.id}` && state.pagePublished) {
    return { kind: 'page', id: release.id, title: release.title, label: 'Saved page' };
  }
  if (state.waiting && state.destination === `change/${state.waiting.id}`) {
    return { kind: 'change', id: state.waiting.id, title: release.title, label: `Waiting proposal · ${state.waiting.verb}` };
  }
  return null;
}

function isSameTarget(target) {
  return state.session?.target?.kind === target.kind && state.session.target.id === target.id;
}

function releaseSteps(revised) {
  const deployment = revised ? [release.rollback, release.deploy] : [release.deploy, release.rollback];
  return [...deployment, release.watch];
}

function releaseChecklist(revised) {
  return `<ol class="release-list">${releaseSteps(revised).map(line => `<li>${line}</li>`).join('')}</ol>`;
}

function releaseMarkdown(revised, newerSource) {
  const intro = newerSource ? `${release.intro} Start during the approved release window.` : release.intro;
  const lines = releaseSteps(revised).map((line, index) =>
    `${index + 1}. ${line.replace('<code>', '`').replace('</code>', '`')}`
  );
  return text([intro, '', '## Release sequence', '', ...lines].join('\n'));
}

function discussKey(primary = false) {
  const target = targetOfDestination();
  if (!target) return '';
  const label = isSameTarget(target) ? 'Show discussion' : 'Discuss';
  return `<button id="discuss-key" class="key${primary ? ' primary' : ''}" type="button" data-action="launch" ${state.sessionOpen ? 'disabled' : ''}>${icon('discuss')} ${label}</button>`;
}

function savedPage() {
  const notice = state.waiting?.id === proposedRewriteId ? `
    <div class="page-notice"><span>A rewrite is waiting for review.</span>
    <a class="inline-link" href="#change/${proposedRewriteId}" data-action="review">See the change</a></div>` : '';
  return `<article class="page-pane">
    <header class="record-header">
      <div><h2 id="record-heading" tabindex="-1">${release.title}</h2><p class="meta">${release.area} <span>${state.newerSource ? 'Edited just now' : 'Edited 2 days ago'}</span></p></div>
      <div class="record-tools"><span class="mode-display">Read</span>${discussKey(!state.sessionOpen && !notice)}</div>
    </header>
    ${notice}
    <div class="page-content">
      <div class="prose">
        <p>${release.intro}${state.newerSource ? ' Start during the approved release window.' : ''}</p>
        <h3>Release sequence</h3>${releaseChecklist(state.acceptedRevision)}
      </div>
      <aside class="locations" aria-label="Where to find it"><h3>Where to find it</h3><span>Release runbook</span><code>ops/release/prod-eu.md</code></aside>
    </div>
  </article>`;
}

function monitoringPage() {
  return `<article class="page-pane">
    <header class="record-header"><div><h2 id="record-heading" tabindex="-1">Monitoring</h2><p class="meta">Operations <span>Edited 3 days ago</span></p></div><span class="mode-display">Read</span></header>
    <div class="prose"><p>Use the Operations dashboard to check the API error rate and request latency after a release.</p>
    <h3>After a deploy</h3><p>Watch the prod-eu dashboard for at least five minutes. Compare the current error rate with the previous release.</p></div>
  </article>`;
}

function reviewKeys(kind) {
  const decisionStyle = state.sessionOpen ? '' : ' primary';
  return `<div class="change-keys">
    ${kind === 'release' ? discussKey() : ''}
    <button class="key" type="button" data-action="reject" data-kind="${kind}">Reject</button>
    <button class="key${decisionStyle}" type="button" data-action="accept" data-kind="${kind}">Accept</button>
  </div>`;
}

function releaseChange(change) {
  const bodyLabel = change.verb === 'New page' ? 'Page that would be added to Operations' : 'Proposed text';
  const before = change.verb === 'Rewrite page' ? `
    <figcaption>Saved text</figcaption><pre class="before">${releaseMarkdown(false, state.newerSource)}</pre>` : '';
  return `<article class="change-card" id="${change.id}" aria-labelledby="change-title">
    <header class="change-head">
      <span class="change-verb">${icon('page')} ${change.verb}</span>
      <div><h3 id="change-title" tabindex="-1">${release.title}</h3>
      <p class="meta"><code class="anchor">task:VG-42</code> <span>${change.revised ? 'Updated just now' : '12 minutes ago'}</span></p></div>
      ${reviewKeys('release')}
    </header>
    <div class="change-detail">
      <p>${change.reason}</p>
      <figure class="change-copy">${before}<figcaption>${bodyLabel}</figcaption><pre>${releaseMarkdown(change.revised, state.newerSource)}</pre></figure>
    </div>
  </article>`;
}

function entryChange() {
  if (state.destination !== `change/${entryId}`) {
    return `<button class="change-neighbor" type="button" data-action="show-change" data-id="${entryId}">
      <span class="change-verb">${icon('pin')} New entry</span><span>Operations dashboard</span>${icon('chevron')}
    </button>`;
  }
  return `<article class="change-card" id="${entryId}" aria-labelledby="change-title">
    <header class="change-head">
      <span class="change-verb">${icon('pin')} New entry</span>
      <div><h3 id="change-title" tabindex="-1">Operations dashboard</h3><p class="meta">Monitoring</p></div>
      ${reviewKeys('entry')}
    </header>
    <div class="change-detail"><p>Add the production dashboard to Where to find it on Monitoring.</p>
      <figure class="change-copy"><figcaption>Entry that would be added</figcaption><pre>grafana.vega.example/d/operations</pre></figure>
    </div>
  </article>`;
}

function changesPane() {
  const count = changesCount();
  const expandedRelease = state.waiting && state.destination === `change/${state.waiting.id}`;
  const releaseCard = expandedRelease ? releaseChange(state.waiting) : state.waiting ? `
    <button class="change-neighbor" type="button" data-action="show-change" data-id="${state.waiting.id}">
      <span class="change-verb">${icon('page')} ${state.waiting.verb}</span><span>${release.title}</span>${icon('chevron')}
    </button>` : '';
  return `<section class="changes-pane" aria-labelledby="record-heading">
    <h2 id="record-heading" tabindex="-1">Changes</h2>
    <div class="waiting-tabs"><span class="selected">Waiting <strong>${count}</strong></span><span>Restructures 0</span></div>
    <p class="changes-summary" id="changes-summary" tabindex="-1">${count ? `${count} waiting, changes take effect after you accept` : 'No changes waiting for review.'}</p>
    ${releaseCard}${state.waitingEntry ? entryChange() : ''}
  </section>`;
}

function changesCount() {
  return Number(Boolean(state.waiting)) + Number(state.waitingEntry);
}

function renderSource() {
  const isChanges = state.destination === 'changes' || state.destination.startsWith('change/');
  const onRelease = state.destination === `page/${release.id}`;
  ui.record.innerHTML = isChanges ? changesPane() : onRelease ? savedPage() : monitoringPage();
  ui['changes-nav'].toggleAttribute('aria-current', isChanges);
  if (isChanges) ui['changes-nav'].setAttribute('aria-current', 'page');
  const monitoringIsCurrent = !isChanges && !onRelease ? 'aria-current="page"' : '';
  const releaseIsCurrent = onRelease ? 'aria-current="page"' : '';
  const releaseLink = state.pagePublished ? `
    <button class="rail-row" data-action="show-page" data-id="${release.id}" type="button" ${releaseIsCurrent}>${release.title}</button>` : '';
  ui['page-links'].innerHTML = `${releaseLink}<button class="rail-row" type="button" data-action="show-page" data-id="monitoring" ${monitoringIsCurrent}>Monitoring</button>`;
  const count = changesCount();
  ui['rail-count'].textContent = count;
  ui['tab-count'].textContent = count;
  ui['tab-count'].hidden = !count;
}

function renderDock() {
  const session = state.session;
  ui['dock-key'].disabled = !session;
  ui['dock-label'].textContent = session ? '1 session' : 'No sessions';
  ui['dock-list'].innerHTML = session ? `
    <button class="dock-session" type="button" data-action="dock-open">
      <span class="session-dot" aria-hidden="true"></span>
      <span><strong>${session.target ? 'Page discussion' : 'Restructure knowledge'}</strong>
      <small>${session.target ? session.target.title : 'Vega'} · ${session.provider} · Knowledge</small></span>${icon('arrow')}
    </button>` : '';
}

function sessionHeading(session) {
  const backLabel = session.target?.kind === 'change' ? 'Back to change' : session.target ? 'Back to page' : 'Back to Knowledge';
  const title = session.target ? 'Page discussion' : 'Restructure knowledge';
  return `<header class="session-head">
    <button class="key ghost back-key" type="button" data-action="hide">${icon('back')} ${backLabel}</button>
    <div class="session-head-line">
      <span class="session-dot" aria-hidden="true"></span><h2 id="session-heading" tabindex="-1">${title}</h2>
      <span class="session-provider">${providerIcon(session.provider)} ${session.provider}</span>
      <button class="icon-key hide-key" type="button" data-action="hide" aria-label="Hide discussion" title="Hide session (Alt+Esc)">${icon('close')}</button>
    </div>
    <div class="subject-line"><strong>${session.target?.title ?? 'Vega'}</strong>
      <span class="subject-kind">${session.target?.label ?? 'Project session'} · ${session.target ? release.area : 'Knowledge'}</span>
    </div>
  </header>`;
}

function turn(session, author, message, detail = '') {
  const developer = author === 'You';
  return `<div class="turn${developer ? ' developer' : ''}">
    <div class="person">${developer ? '' : providerIcon(session.provider)} ${author}</div>
    <p>${text(message)}</p>${detail}
  </div>`;
}

function proposedDraft(reloaded) {
  const latest = reloaded ? '<p>I’ll keep the new release-window instruction.</p>' : '';
  return `<div class="draft"><h3>Release sequence</h3>${releaseChecklist(true)}${latest}</div>`;
}

function sessionNotice(session) {
  if (session.stage === 'stale') {
    return `<div class="session-notice" id="stale-notice" tabindex="-1">
      <strong class="notice-title warning">${icon('warning')} Source changed</strong>
      <p>The saved page was edited during this discussion. Reload it, then confirm the wording against the latest version.</p>
      <button class="key primary" type="button" data-action="reload">Reload source</button>
    </div>`;
  }
  if (session.stage !== 'submitted') return '';
  const resultIsWaiting = state.waiting?.id === session.resultId;
  return `<div class="session-notice" id="submitted-notice" tabindex="-1">
    <strong class="notice-title complete">${icon('check')} ${resultIsWaiting ? 'Revision waiting for review' : 'Review completed'}</strong>
    <p>${resultIsWaiting && session.target.kind === 'change' ? 'The existing proposal now has the revised order.' : resultIsWaiting ? 'Your saved page will update when you accept the rewrite.' : 'The revision has been reviewed.'}</p>
    ${resultIsWaiting ? `<a class="key primary" href="#change/${session.resultId}" data-action="review">Review change ${icon('arrow')}</a>` : ''}
  </div>`;
}

function composer(session) {
  if (session.stage === 'stale') return '<div class="session-ended">Reload the source to continue.</div>';
  if (session.stage === 'submitted') return '<div class="session-ended">Review the revision in Knowledge → Changes.</div>';
  const hasDraft = session.stage === 'draft';
  return `<form class="composer" id="composer">
    <label class="sr-only" for="message">Message ${session.provider}</label>
    <textarea id="message" rows="2" placeholder="Message ${session.provider}…"></textarea>
    <div class="composer-actions">
      <span class="shortcut">Enter to send · Shift+Enter for a new line</span>
      <div class="change-keys">
        ${hasDraft ? '<button class="key primary" type="button" data-action="submit-revision">Submit revision for review</button>' : ''}
        <button id="send" class="key${hasDraft ? '' : ' primary'}" type="submit" disabled>Send ${icon('arrow')}</button>
      </div>
    </div>
  </form>`;
}

function discussionView(session) {
  const transcript = session.turns.map(entry => turn(session, entry.author, entry.message, entry.detail)).join('');
  return `${sessionHeading(session)}<div class="conversation" id="conversation" aria-label="Conversation">${transcript}${sessionNotice(session)}</div>${composer(session)}`;
}

function otherSessionView(session) {
  const transcript = session.turns.map(entry => turn(session, entry.author, entry.message, entry.detail)).join('');
  return `${sessionHeading(session)}<div class="conversation" id="conversation">
    ${turn(session, session.provider, 'I’m checking which Knowledge pages cover the same ground before proposing a restructure.')}
    <p class="busy-progress">Reviewing the Operations pages…</p>
    ${transcript}
  </div>${composer(session)}`;
}

function renderSession() {
  const session = state.session;
  const isOpen = Boolean(state.sessionOpen && session);
  ui.session.hidden = !isOpen;
  ui.workspace.classList.toggle('session-open', isOpen);
  ui.session.innerHTML = !isOpen ? '' : session.target ? discussionView(session) : otherSessionView(session);
}

function render() {
  renderSource();
  renderSession();
  renderDock();
}

function speak(message) {
  ui.announcement.textContent = message;
}

function focusOn(id) {
  document.getElementById(id)?.focus();
}

function writeAddress(path, replace = false) {
  if (location.hash === `#${path}`) return;
  if (replace) history.replaceState(null, '', `#${path}`);
  else history.pushState(null, '', `#${path}`);
}

function showRecord(path, focusId = 'record-heading') {
  state.destination = path;
  state.sessionOpen = false;
  writeAddress(path);
  render();
  ui.record.scrollTop = 0;
  focusOn(focusId);
}

function targetPath(target) {
  if (target.kind === 'change' && target.id !== state.waiting?.id) {
    return state.pagePublished ? `page/${release.id}` : 'changes';
  }
  return `${target.kind}/${target.id}`;
}

function showSession() {
  const session = state.session;
  if (!session) return;
  if (session.target) {
    state.destination = targetPath(session.target);
    writeAddress(state.destination);
  }
  state.sessionOpen = true;
  render();
  focusOn(document.getElementById('message') ? 'message' : 'session-heading');
  scrollConversation();
}

function scrollConversation() {
  const conversation = document.getElementById('conversation');
  if (conversation) conversation.scrollTop = conversation.scrollHeight;
}

function hideSession() {
  state.sessionOpen = false;
  render();
  focusOn(targetOfDestination() ? 'discuss-key' : 'dock-key');
}

function openDiscussion(target) {
  const source = target.kind === 'page' ? 'the saved page' : 'the proposed text';
  state.session = {
    target,
    provider: state.provider,
    stage: 'feedback',
    turns: [{ author: state.provider, message: `I’ve read ${source} for “${target.title}”. What would you like to change?` }],
    resultId: null
  };
  showSession();
  speak(`Discussion opened for ${target.title}.`);
}

function showConflict(target, trigger) {
  const existing = state.session;
  const existingSubject = existing.target ? `the discussion for “${existing.target.title}”` : 'Restructure knowledge';
  state.launchTarget = target;
  state.conflictTrigger = trigger;
  ui['conflict-description'].textContent = `${existingSubject[0].toUpperCase()}${existingSubject.slice(1)} is running on Vega with ${existing.provider}. Retrying will close that session.`;
  ui['open-existing'].textContent = `Open ${existing.provider === 'Claude Code' ? 'Claude' : existing.provider} chat`;
  ui.retry.textContent = existing.provider === state.provider
    ? `Close ${existing.provider === 'Claude Code' ? 'Claude' : existing.provider} and retry`
    : `Close ${existing.provider === 'Claude Code' ? 'Claude' : existing.provider} and retry with ${state.provider}`;
  ui.conflict.showModal();
}

function launch(trigger) {
  const target = targetOfDestination();
  if (!target) return;
  if (!state.session) openDiscussion(target);
  else if (isSameTarget(target)) showSession();
  else showConflict(target, trigger);
}

function linesForDraft(reloaded) {
  return reloaded ? 'I’ve loaded the current saved page. Please confirm this order against the updated source.' : 'I’ve moved the rollback check ahead of the deploy command. Here’s the wording for review.';
}

function addDraft(session, reloaded) {
  session.stage = 'draft';
  session.turns.push({
    author: session.provider,
    message: linesForDraft(reloaded),
    detail: proposedDraft(reloaded)
  });
}

function updateTranscript(focusId) {
  renderSession();
  scrollConversation();
  focusOn(focusId);
}

function submitRevision(request = submitMessage) {
  const session = state.session;
  if (!session?.target || session.stage !== 'draft') return;
  session.turns.push({ author: 'You', message: request });
  if (state.scenario === 'stale' && !state.newerSource) {
    state.newerSource = true;
    session.stage = 'stale';
    renderSource();
    updateTranscript('stale-notice');
    speak('Source changed. Reload the saved page to continue.');
    return;
  }

  const reason = 'Verify the last healthy release before deploying to prod-eu.';
  state.waiting = session.target.kind === 'change'
    ? { ...state.waiting, reason, revised: true }
    : { id: proposedRewriteId, verb: 'Rewrite page', reason, revised: true };
  session.resultId = state.waiting.id;
  session.stage = 'submitted';
  renderSource();
  updateTranscript('submitted-notice');
  speak('Revision waiting for review. Review change is available.');
}

function sendMessage() {
  const session = state.session;
  const message = document.getElementById('message')?.value.trim();
  if (!session || !message) return;
  if (session.target && session.stage === 'draft' && /^(?:please\s+)?submit(?:\s+(?:the|this|it|revision|draft|for|review))*[.!]?$/i.test(message)) {
    submitRevision(message);
    return;
  }
  session.turns.push({ author: 'You', message });
  if (session.target && /rollback/i.test(message) && /deploy/i.test(message)) {
    addDraft(session, state.newerSource);
    speak('Revised release sequence is ready to review.');
  } else {
    const reply = !session.target
      ? 'I’ll keep that in mind while reviewing the Operations pages.'
      : session.stage === 'draft'
        ? 'The revised order is ready. Submit it for review when you’re happy with the wording.'
        : 'Which part of the release sequence should change?';
    session.turns.push({ author: session.provider, message: reply });
  }
  updateTranscript('message');
}

function reloadSource() {
  const session = state.session;
  if (!session || session.stage !== 'stale') return;
  addDraft(session, true);
  updateTranscript('message');
  speak('Current source loaded. Confirm the revised order before submitting.');
}

function useProvider(provider) {
  state.provider = provider;
  ui['provider-name'].textContent = provider;
  ui['provider-mark'].innerHTML = providerIcon(provider);
  ui['provider-key'].setAttribute('aria-label', `Session provider, ${provider}`);
  for (const choice of ui.providers.querySelectorAll('button')) {
    choice.setAttribute('aria-pressed', String(choice.dataset.provider === provider));
  }
  ui.providers.hidePopover();
  focusOn('provider-key');
}

function settleChange(action, kind) {
  const accepted = action === 'accept';
  if (kind === 'entry') state.waitingEntry = false;
  else {
    if (accepted) {
      state.pagePublished = true;
      state.acceptedRevision = state.waiting.revised;
    }
    state.waiting = null;
  }
  showRecord('changes', 'changes-summary');
  speak(accepted ? 'Change accepted.' : 'Change rejected.');
}

function initialDestination() {
  return state.scenario === 'waiting' ? `change/${waitingAddId}` : `page/${release.id}`;
}

function resetScenario(scenario, respectAddress = false) {
  state.scenario = scenarios.includes(scenario) ? scenario : 'saved';
  state.waiting = state.scenario === 'waiting' ? waitingRelease() : null;
  state.waitingEntry = true;
  state.pagePublished = state.scenario !== 'waiting';
  state.acceptedRevision = false;
  state.newerSource = false;
  state.sessionOpen = false;
  state.session = state.scenario === 'busy' ? { target: null, provider: 'Claude Code', stage: 'feedback', turns: [] } : null;
  state.destination = respectAddress ? validAddress(location.hash.slice(1)) : initialDestination();
  const url = new URL(location.href);
  url.searchParams.set('scenario', state.scenario);
  url.hash = state.destination;
  history.replaceState(null, '', url);
  for (const key of document.querySelectorAll('[data-scenario]')) {
    key.setAttribute('aria-pressed', String(key.dataset.scenario === state.scenario));
  }
  render();
}

function validAddress(path) {
  if (path === 'changes' || path === 'page/monitoring') return path;
  if (path === `page/${release.id}` && state.pagePublished) return path;
  if (state.waiting && path === `change/${state.waiting.id}`) return path;
  if (path === `change/${entryId}` && state.waitingEntry) return path;
  return initialDestination();
}

function selectChanges() {
  const first = state.waiting?.id ?? (state.waitingEntry ? entryId : null);
  showRecord(first ? `change/${first}` : 'changes');
}

function openReview(event, button) {
  event.preventDefault();
  showRecord(button.hash.slice(1), 'change-title');
  ui.record.scrollTop = 0;
  speak(`Opened the waiting change for ${release.title}.`);
}

function openExisting() {
  state.conflictTrigger = null;
  ui.conflict.close();
  showSession();
}

function retryDiscussion() {
  const target = state.launchTarget;
  state.conflictTrigger = null;
  ui.conflict.close();
  if (target) openDiscussion(target);
}

function runAction(event) {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, scenario, provider, id, kind } = button.dataset;
  switch (action) {
    case 'scenario': resetScenario(scenario); break;
    case 'provider': useProvider(provider); break;
    case 'show-changes': selectChanges(); break;
    case 'show-change': showRecord(`change/${id}`, 'change-title'); break;
    case 'show-page': showRecord(`page/${id}`); break;
    case 'launch': launch(button); break;
    case 'hide': hideSession(); break;
    case 'dock-open': ui['dock-list'].hidePopover(); showSession(); break;
    case 'open-existing': openExisting(); break;
    case 'retry': retryDiscussion(); break;
    case 'submit-revision': submitRevision(); break;
    case 'reload': reloadSource(); break;
    case 'review': openReview(event, button); break;
    case 'accept':
    case 'reject': settleChange(action, kind); break;
  }
}

function handleKeys(event) {
  if (event.altKey && event.key === 'Escape' && state.sessionOpen && !ui.conflict.open) {
    event.preventDefault();
    hideSession();
  }
  if (event.target.id === 'message' && event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    sendMessage();
  }
}

function applyMotionPreference(preference) {
  document.documentElement.dataset.motion = preference.matches ? 'reduced' : 'full';
}

function configureMotion() {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  applyMotionPreference(preference);
  preference.addEventListener('change', applyMotionPreference);
}

function start() {
  for (const element of document.querySelectorAll('[data-glyph]')) element.innerHTML = icon(element.dataset.glyph);
  const scenario = new URL(location.href).searchParams.get('scenario');
  resetScenario(scenario, true);
  configureMotion();
  document.addEventListener('click', runAction);
  document.addEventListener('keydown', handleKeys);
  document.addEventListener('input', event => {
    if (event.target.id === 'message') document.getElementById('send').disabled = !event.target.value.trim();
  });
  document.addEventListener('submit', event => {
    if (event.target.id !== 'composer') return;
    event.preventDefault();
    sendMessage();
  });
  window.addEventListener('popstate', () => showRecord(validAddress(location.hash.slice(1))));
  ui.conflict.addEventListener('close', () => {
    state.conflictTrigger?.focus();
    state.conflictTrigger = null;
  });
}

start();
