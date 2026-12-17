(() => {
  const pageRevision = document.currentScript?.dataset.revision;
  if (!pageRevision) return;

  const ROOT_ID = '__rekall-preview-root';
  const STATUS_URL = '/__rekall_preview/status';
  const COMMENTS_URL = '/__rekall_preview/comments';

  const state = {
    selectMode: false,
    taskCode: '',
    commentsSent: 0,
    hasLiveSession: false,
    publishedRevision: pageRevision,
    hoveredEl: null,
    selectedEl: null,
    sending: false,
    toastTimer: null,
  };

  function mount() {
    if (document.getElementById(ROOT_ID)) return;
    const host = document.createElement('div');
    host.id = ROOT_ID;
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
    (document.body || document.documentElement).appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host {
          all: initial;
          font-family: system-ui, -apple-system, sans-serif;
          color: #f4f4f5;
        }
        * { box-sizing: border-box; }
        .highlight {
          position: fixed;
          pointer-events: none;
          border: 2px solid #f59e0b;
          background: rgba(245, 158, 11, 0.12);
          border-radius: 4px;
          transition: top 40ms ease, left 40ms ease, width 40ms ease, height 40ms ease;
          display: none;
        }
        .tooltip {
          position: fixed;
          pointer-events: none;
          background: #18181b;
          color: #fafafa;
          border: 1px solid #3f3f46;
          border-radius: 6px;
          padding: 4px 8px;
          font-size: 11px;
          line-height: 1.35;
          max-width: 340px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
          display: none;
        }
        .tooltip .tag { color: #fbbf24; font-weight: 600; margin-right: 4px; }
        .pill {
          position: fixed;
          right: 16px;
          bottom: 16px;
          pointer-events: auto;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: rgba(24, 24, 27, 0.94);
          backdrop-filter: blur(8px);
          border: 1px solid #3f3f46;
          border-radius: 999px;
          padding: 6px 10px 6px 12px;
          font-size: 12px;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
        }
        .dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #71717a;
          flex-shrink: 0;
        }
        .dot.live { background: #22c55e; }
        .code {
          font-weight: 600;
          letter-spacing: 0.02em;
          color: #fafafa;
        }
        .toggle {
          appearance: none;
          border: 1px solid #52525b;
          background: #27272a;
          color: #fafafa;
          border-radius: 999px;
          padding: 4px 10px;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
        }
        .toggle:hover { background: #3f3f46; }
        .toggle.active {
          background: #f59e0b;
          border-color: #f59e0b;
          color: #18181b;
          font-weight: 600;
        }
        .count {
          min-width: 20px;
          height: 20px;
          padding: 0 6px;
          border-radius: 999px;
          background: #27272a;
          color: #d4d4d8;
          font-size: 11px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .revision {
          position: fixed;
          right: 16px;
          bottom: 62px;
          pointer-events: auto;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
          max-width: min(340px, calc(100vw - 32px));
          padding: 8px 10px;
          background: #18181b;
          border: 1px solid #52525b;
          border-radius: 8px;
          font-size: 12px;
        }
        .revision[hidden] { display: none; }
        .toast {
          position: fixed;
          right: 16px;
          bottom: 62px;
          pointer-events: none;
          background: #18181b;
          color: #bbf7d0;
          border: 1px solid #166534;
          border-radius: 8px;
          padding: 6px 12px;
          font-size: 12px;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
          opacity: 0;
          transform: translateY(4px);
          transition: opacity 150ms ease, transform 150ms ease;
        }
        .toast.visible { opacity: 1; transform: translateY(0); }
        .popover {
          position: fixed;
          pointer-events: auto;
          width: 340px;
          max-width: calc(100vw - 24px);
          background: #18181b;
          border: 1px solid #3f3f46;
          border-radius: 12px;
          padding: 12px;
          box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
          display: none;
          flex-direction: column;
          gap: 8px;
        }
        .popover.open { display: flex; }
        .pop-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .pop-selector {
          font-family: ui-monospace, monospace;
          font-size: 11px;
          color: #fbbf24;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .pop-text {
          font-size: 11px;
          color: #a1a1aa;
          background: #27272a;
          border-radius: 6px;
          padding: 5px 8px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .pop-textarea {
          width: 100%;
          min-height: 76px;
          resize: vertical;
          background: #09090b;
          color: #fafafa;
          border: 1px solid #3f3f46;
          border-radius: 8px;
          padding: 8px 10px;
          font-family: inherit;
          font-size: 13px;
          line-height: 1.4;
          outline: none;
        }
        .pop-textarea:focus { border-color: #f59e0b; }
        .pop-error {
          display: none;
          font-size: 12px;
          color: #fca5a5;
          background: rgba(127, 29, 29, 0.45);
          border: 1px solid #991b1b;
          border-radius: 6px;
          padding: 6px 8px;
          line-height: 1.35;
        }
        .pop-error.visible { display: block; }
        .pop-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .pop-hint {
          font-size: 11px;
          color: #71717a;
        }
        .btn-row { display: flex; gap: 6px; }
        .btn {
          appearance: none;
          border: 1px solid #52525b;
          background: #27272a;
          color: #fafafa;
          border-radius: 7px;
          padding: 5px 10px;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
        }
        .btn:hover { background: #3f3f46; }
        .btn.primary {
          background: #f59e0b;
          border-color: #f59e0b;
          color: #18181b;
          font-weight: 600;
        }
        .btn.primary:hover { background: #fbbf24; }
        .btn:disabled { opacity: 0.55; cursor: default; }
      </style>
      <div class="highlight" part="highlight"></div>
      <div class="tooltip" part="tooltip"></div>
      <div class="toast" role="status" aria-live="polite"></div>
      <div class="revision" hidden>
        <span role="status">A new revision is available.</span>
        <button type="button" class="btn revision-btn">Open new revision</button>
      </div>
      <div class="popover" role="dialog" aria-label="Send preview comment">
        <div class="pop-head">
          <span class="pop-selector"></span>
        </div>
        <div class="pop-text"></div>
        <textarea class="pop-textarea" aria-label="Comment" placeholder="Describe the change you want on this element..."></textarea>
        <div class="pop-error" role="alert"></div>
        <div class="pop-actions">
          <span class="pop-hint">Cmd/Ctrl+Enter to send</span>
          <div class="btn-row">
            <button type="button" class="btn cancel-btn">Cancel</button>
            <button type="button" class="btn primary send-btn">Send</button>
          </div>
        </div>
      </div>
      <div class="pill">
        <span class="dot" title="Session status"></span>
        <span class="code">Rekall</span>
        <button type="button" class="toggle" title="Toggle element picker (Alt+Shift+C)">Select element</button>
        <span class="count" title="Comments sent">0</span>
      </div>
    `;

    const els = {
      host,
      highlight: shadow.querySelector('.highlight'),
      tooltip: shadow.querySelector('.tooltip'),
      toast: shadow.querySelector('.toast'),
      popover: shadow.querySelector('.popover'),
      revision: shadow.querySelector('.revision'),
      revisionBtn: shadow.querySelector('.revision-btn'),
      popSelector: shadow.querySelector('.pop-selector'),
      popText: shadow.querySelector('.pop-text'),
      textarea: shadow.querySelector('.pop-textarea'),
      popError: shadow.querySelector('.pop-error'),
      cancelBtn: shadow.querySelector('.cancel-btn'),
      sendBtn: shadow.querySelector('.send-btn'),
      dot: shadow.querySelector('.dot'),
      code: shadow.querySelector('.code'),
      toggle: shadow.querySelector('.toggle'),
      count: shadow.querySelector('.count'),
    };

    function isOwnNode(target) {
      return !target || target === host || (target instanceof Node && host.contains(target));
    }

    function setSelectMode(enabled) {
      state.selectMode = enabled;
      els.toggle.classList.toggle('active', enabled);
      els.toggle.textContent = enabled ? 'Picking…' : 'Select element';
      if (!enabled) {
        hideHover();
      }
    }

    function hideHover() {
      state.hoveredEl = null;
      els.highlight.style.display = 'none';
      els.tooltip.style.display = 'none';
    }

    function showToast(message) {
      els.toast.textContent = message;
      els.toast.classList.add('visible');
      if (state.toastTimer) clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(() => els.toast.classList.remove('visible'), 2400);
    }

    function renderStatus() {
      els.code.textContent = state.taskCode || 'Rekall';
      els.count.textContent = String(state.commentsSent);
      els.dot.classList.toggle('live', state.hasLiveSession);
    }

    function openCurrentRevision() {
      window.location.replace('/');
    }

    function showPublishedRevision() {
      const updated = state.publishedRevision !== pageRevision;
      els.revision.hidden = !updated;
      if (updated && !state.selectedEl && !state.sending) {
        openCurrentRevision();
      }
    }

    async function refreshStatus() {
      try {
        const res = await fetch(STATUS_URL, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        state.taskCode = data.taskCode || '';
        state.commentsSent = Number(data.commentsSent || 0);
        state.hasLiveSession = Boolean(data.hasLiveSession);
        state.publishedRevision = data.revision;
        renderStatus();
        showPublishedRevision();
      } catch {
        state.hasLiveSession = false;
        renderStatus();
      } finally {
        setTimeout(refreshStatus, 1500);
      }
    }

    function buildSelector(el) {
      if (!(el instanceof Element)) return '';
      const testId = el.getAttribute('data-testid');
      if (testId) return `[data-testid="${cssEscape(testId)}"]`;
      if (el.id) return `#${cssEscape(el.id)}`;

      const parts = [];
      let cur = el;
      while (cur && cur.nodeType === 1 && parts.length < 4) {
        if (cur === document.body || cur === document.documentElement) break;
        const tid = cur.getAttribute('data-testid');
        if (tid) {
          parts.unshift(`[data-testid="${cssEscape(tid)}"]`);
          break;
        }
        if (cur.id) {
          parts.unshift(`#${cssEscape(cur.id)}`);
          break;
        }
        let seg = cur.tagName.toLowerCase();
        const classes = Array.from(cur.classList)
          .filter((c) => c && !/^(hover:|focus:|active:|sm:|md:|lg:|xl:|dark:|v-)/.test(c) && c.length <= 32)
          .slice(0, 2);
        if (classes.length > 0) {
          seg += classes.map((c) => `.${cssEscape(c)}`).join('');
        } else if (cur.parentElement) {
          const siblings = Array.from(cur.parentElement.children).filter((s) => s.tagName === cur.tagName);
          if (siblings.length > 1) {
            seg += `:nth-of-type(${siblings.indexOf(cur) + 1})`;
          }
        }
        parts.unshift(seg);
        cur = cur.parentElement;
      }
      return parts.join(' > ') || el.tagName.toLowerCase();
    }

    function cssEscape(value) {
      if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
        return CSS.escape(value);
      }
      return String(value).replace(/([^\w-])/g, '\\$1');
    }

    function updateHover(el) {
      if (!el || !(el instanceof Element)) {
        hideHover();
        return;
      }
      const rect = el.getBoundingClientRect();
      els.highlight.style.display = 'block';
      els.highlight.style.top = `${rect.top}px`;
      els.highlight.style.left = `${rect.left}px`;
      els.highlight.style.width = `${rect.width}px`;
      els.highlight.style.height = `${rect.height}px`;

      const tag = el.tagName.toLowerCase();
      const selector = buildSelector(el);
      els.tooltip.innerHTML = '';
      const tagSpan = document.createElement('span');
      tagSpan.className = 'tag';
      tagSpan.textContent = tag;
      els.tooltip.appendChild(tagSpan);
      els.tooltip.appendChild(document.createTextNode(selector));
      els.tooltip.style.display = 'block';
      const tipTop = rect.top > 34 ? rect.top - 28 : Math.min(window.innerHeight - 32, rect.bottom + 6);
      const tipLeft = Math.max(8, Math.min(window.innerWidth - 350, rect.left));
      els.tooltip.style.top = `${tipTop}px`;
      els.tooltip.style.left = `${tipLeft}px`;
    }

    function openPopover(el) {
      state.selectedEl = el;
      const selector = buildSelector(el);
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      els.popSelector.textContent = selector;
      els.popText.textContent = text ? text.slice(0, 140) : '(no text)';
      els.popError.textContent = '';
      els.popError.classList.remove('visible');
      els.popover.classList.add('open');

      const rect = el.getBoundingClientRect();
      const popWidth = 340;
      const popHeight = 230;
      let left = rect.left;
      if (left + popWidth > window.innerWidth - 12) {
        left = window.innerWidth - popWidth - 12;
      }
      left = Math.max(12, left);
      let top = rect.bottom + 10;
      if (top + popHeight > window.innerHeight - 64) {
        top = Math.max(12, rect.top - popHeight - 10);
      }
      els.popover.style.left = `${left}px`;
      els.popover.style.top = `${top}px`;
      els.textarea.focus();
    }

    function closePopover() {
      state.selectedEl = null;
      els.popover.classList.remove('open');
      els.popError.textContent = '';
      els.popError.classList.remove('visible');
      els.textarea.value = '';
    }

    function dismissDraft() {
      if (state.sending) return;
      closePopover();
      showPublishedRevision();
    }

    async function sendComment() {
      if (state.sending || !state.selectedEl) return;
      const comment = els.textarea.value.trim();
      if (!comment) {
        els.popError.textContent = 'Write a comment before sending.';
        els.popError.classList.add('visible');
        return;
      }
      const el = state.selectedEl;
      const rect = el.getBoundingClientRect();
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      const payload = {
        revision: pageRevision,
        comment,
        element: {
          selector: buildSelector(el),
          tag: el.tagName.toLowerCase(),
          text: text ? text.slice(0, 240) : null,
          pageUrl: `${window.location.pathname}${window.location.search}${window.location.hash}`,
          outerHtmlSnippet: (el.outerHTML || '').slice(0, 800) || null,
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        },
      };

      state.sending = true;
      els.sendBtn.disabled = true;
      els.cancelBtn.disabled = true;
      els.textarea.readOnly = true;
      els.revisionBtn.disabled = true;
      els.popError.classList.remove('visible');
      try {
        const res = await fetch(COMMENTS_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          els.popError.textContent = data.message || `Request failed (${res.status}).`;
          els.popError.classList.add('visible');
          return;
        }
        state.commentsSent = Number(data.commentsSent ?? state.commentsSent + 1);
        state.hasLiveSession = true;
        renderStatus();
        closePopover();
        showToast('Sent to session');
      } catch (err) {
        els.popError.textContent = err instanceof Error ? err.message : 'Failed to reach the Rekall mockup.';
        els.popError.classList.add('visible');
      } finally {
        state.sending = false;
        els.sendBtn.disabled = false;
        els.cancelBtn.disabled = false;
        els.textarea.readOnly = false;
        els.revisionBtn.disabled = false;
      }
    }

    els.revisionBtn.addEventListener('click', openCurrentRevision);

    els.toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setSelectMode(!state.selectMode);
    });

    els.cancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dismissDraft();
    });

    els.sendBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      sendComment();
    });

    els.textarea.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        sendComment();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        dismissDraft();
      }
    });

    document.addEventListener(
      'mousemove',
      (e) => {
        if (!state.selectMode || els.popover.classList.contains('open')) return;
        const target = e.target;
        if (isOwnNode(target)) {
          hideHover();
          return;
        }
        if (target !== state.hoveredEl) {
          state.hoveredEl = target;
          updateHover(target);
        }
      },
      true
    );

    document.addEventListener(
      'click',
      (e) => {
        if (!state.selectMode) return;
        if (isOwnNode(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (!state.selectedEl && e.target instanceof Element) {
          updateHover(e.target);
          openPopover(e.target);
        }
      },
      true
    );

    document.addEventListener('keydown', (e) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setSelectMode(!state.selectMode);
      } else if (e.key === 'Escape') {
        if (els.popover.classList.contains('open')) {
          dismissDraft();
        } else if (state.selectMode) {
          setSelectMode(false);
        }
      }
    });

    refreshStatus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
