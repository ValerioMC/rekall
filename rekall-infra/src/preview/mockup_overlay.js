(() => {
  const pageRevision = document.currentScript?.dataset.revision;
  if (!pageRevision) return;

  const ROOT_ID = '__rekall-preview-root';
  const STATUS_URL = '/__rekall_preview/status';
  const COMMENTS_URL = '/__rekall_preview/comments';
  const APPROVE_URL = '/__rekall_preview/approve';

  const state = {
    selectMode: false,
    taskCode: '',
    commentsSent: 0,
    hasLiveSession: false,
    publishedRevision: pageRevision,
    hoveredEl: null,
    selectedEl: null,
    sending: false,
    approving: false,
    approved: false,
    noticeDismissed: false,
    pollTimer: null,
    toastTimer: null,
  };

  function shortRev(rev) {
    if (!rev) return '';
    return rev.length > 10 ? rev.slice(0, 8) : rev;
  }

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
          --canvas: #0d1017;
          --surface: #151922;
          --surface-raised: #1d2330;
          --surface-hover: #262d3c;
          --border: #2a3243;
          --border-strong: #3b4558;
          --border-field: #5e6a82;
          --text: #f2f5f9;
          --text-muted: #a3acba;
          --text-subtle: #8c96a6;
          --accent: #eaa43c;
          --accent-hover: #f2b454;
          --accent-strong: #ffd88e;
          --accent-deep: #a8651a;
          --accent-ink: #2b1804;
          --safe: #3ddc97;
          --safe-tint: rgba(61, 220, 151, 0.12);
          --safe-edge: rgba(61, 220, 151, 0.34);
          --warn: #f3c04a;
          --danger: #fb7185;
          --shadow-key: 0 1px 0 rgb(255 255 255 / 0.05), 0 1px 2px rgb(0 0 0 / 0.5);
          --shadow-lift: 0 1px 2px rgb(0 0 0 / 0.55), 0 10px 22px -8px rgb(0 0 0 / 0.65);
          --shadow-modal: 0 40px 80px -24px rgb(0 0 0 / 0.9);
          --font-sans: "Fira Sans", ui-sans-serif, -apple-system, BlinkMacSystemFont, sans-serif;
          --font-mono: "Fira Code Variable", ui-monospace, SFMono-Regular, Menlo, monospace;
          font-family: var(--font-sans);
          color: var(--text);
          -webkit-font-smoothing: antialiased;
        }
        *, *::before, *::after { box-sizing: border-box; }
        [hidden] { display: none !important; }

        .highlight {
          position: fixed;
          pointer-events: none;
          border: 2px solid var(--accent);
          background: rgba(234, 164, 60, 0.12);
          border-radius: 4px;
          transition: top 40ms ease, left 40ms ease, width 40ms ease, height 40ms ease;
          display: none;
        }
        .tooltip {
          position: fixed;
          pointer-events: none;
          background: var(--surface);
          color: var(--text);
          border: 1px solid var(--border-strong);
          border-radius: 5px;
          padding: 4px 8px;
          font-family: var(--font-mono);
          font-size: 11px;
          line-height: 1.35;
          max-width: 340px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          box-shadow: var(--shadow-lift);
          display: none;
        }
        .tooltip .tag { color: var(--accent); font-weight: 600; margin-right: 5px; }

        .rk-overlay-dock {
          position: fixed;
          right: 16px;
          bottom: 16px;
          pointer-events: auto;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 40px;
          padding: 4px 5px 4px 12px;
          background: var(--surface);
          border: 1px solid var(--border-strong);
          border-radius: 9999px;
          box-shadow: var(--shadow-lift);
          max-width: calc(100vw - 32px);
        }
        .rk-identity {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding-right: 4px;
          min-width: 0;
        }
        .rk-dot {
          width: 8px;
          height: 8px;
          border-radius: 9999px;
          background: var(--text-subtle);
          flex-shrink: 0;
        }
        .rk-dot.live { background: var(--safe); }
        .rk-code {
          font-family: var(--font-mono);
          font-size: 12px;
          font-weight: 500;
          letter-spacing: 0.01em;
          color: var(--text);
          white-space: nowrap;
        }
        .rk-divider {
          width: 1px;
          height: 18px;
          background: var(--border);
          flex-shrink: 0;
        }
        .rk-btn-select {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 30px;
          padding: 0 11px;
          background: var(--surface-raised);
          border: 1px solid var(--border-strong);
          border-radius: 9999px;
          color: var(--text);
          font-family: var(--font-sans);
          font-size: 12.5px;
          font-weight: 500;
          line-height: 1;
          cursor: pointer;
          white-space: nowrap;
          box-shadow: var(--shadow-key);
          transition: background 140ms ease, border-color 140ms ease;
        }
        .rk-btn-select:hover:not(:disabled) {
          background: var(--surface-hover);
          border-color: var(--border-field);
        }
        .rk-btn-select:focus-visible {
          outline: 2px solid var(--accent);
          outline-offset: 2px;
        }
        .rk-btn-select.active {
          background: var(--surface-hover);
          border-color: var(--accent);
          color: var(--accent-strong);
        }
        .rk-btn-select:disabled {
          background: var(--surface);
          border-color: var(--border);
          color: var(--text-subtle);
          box-shadow: none;
          cursor: default;
        }
        .rk-select-short { display: none; }

        .rk-count {
          min-width: 24px;
          height: 24px;
          padding: 0 7px;
          background: var(--canvas);
          border: 1px solid var(--border);
          border-radius: 9999px;
          color: var(--text-muted);
          font-family: var(--font-mono);
          font-size: 11.5px;
          font-weight: 500;
          font-variant-numeric: tabular-nums;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .rk-btn-ok {
          appearance: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          height: 30px;
          padding: 0 14px;
          background: var(--accent);
          border: 1px solid var(--accent-deep);
          border-radius: 9999px;
          color: var(--accent-ink);
          font-family: var(--font-sans);
          font-size: 12.5px;
          font-weight: 600;
          line-height: 1;
          cursor: pointer;
          white-space: nowrap;
          box-shadow: inset 0 1px 0 var(--accent-strong), 0 1px 2px rgb(0 0 0 / 0.45);
          transition: background 140ms ease, transform 90ms ease;
        }
        .rk-btn-ok:hover:not(:disabled) { background: var(--accent-hover); }
        .rk-btn-ok:active:not(:disabled) { transform: translateY(1px); }
        .rk-btn-ok:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .rk-btn-ok.is-busy {
          background: var(--accent);
          border-color: var(--accent-deep);
          color: var(--accent-ink);
          cursor: default;
          pointer-events: none;
        }
        .rk-btn-ok.is-disabled {
          background: var(--surface);
          border-color: var(--border);
          color: var(--text-subtle);
          box-shadow: none;
          cursor: default;
        }

        .rk-icon { width: 14px; height: 14px; flex-shrink: 0; display: block; }
        @keyframes rk-spin { to { transform: rotate(360deg); } }
        .rk-spinner {
          width: 13px;
          height: 13px;
          flex-shrink: 0;
          animation: rk-spin 800ms linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .rk-spinner { animation: none; }
        }

        .rk-notice {
          position: fixed;
          right: 16px;
          bottom: 66px;
          pointer-events: auto;
          width: 364px;
          max-width: calc(100vw - 32px);
          background: var(--surface);
          border: 1px solid var(--border-strong);
          border-radius: 8px;
          padding: 12px 14px;
          box-shadow: var(--shadow-lift);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .rk-notice-head { display: flex; align-items: flex-start; gap: 9px; }
        .rk-notice-icon {
          width: 16px;
          height: 16px;
          margin-top: 1px;
          color: var(--warn);
          flex-shrink: 0;
        }
        .rk-notice-copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
        .rk-notice-title {
          margin: 0;
          font-size: 13.5px;
          font-weight: 600;
          color: var(--text);
          line-height: 1.3;
        }
        .rk-notice-body {
          margin: 0;
          font-size: 12.5px;
          color: var(--text-muted);
          line-height: 1.45;
        }
        .rk-notice-actions {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 8px;
        }
        .rk-btn-secondary {
          appearance: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 30px;
          padding: 0 12px;
          background: var(--surface-raised);
          border: 1px solid var(--border-strong);
          border-radius: 5px;
          color: var(--text);
          font-family: var(--font-sans);
          font-size: 12.5px;
          font-weight: 500;
          cursor: pointer;
          box-shadow: var(--shadow-key);
        }
        .rk-btn-secondary:hover:not(:disabled) { background: var(--surface-hover); }
        .rk-btn-secondary:disabled { color: var(--text-subtle); cursor: default; }
        .rk-btn-primary-rect {
          appearance: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          height: 30px;
          padding: 0 12px;
          background: var(--accent);
          border: 1px solid var(--accent-deep);
          border-radius: 5px;
          color: var(--accent-ink);
          font-family: var(--font-sans);
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          box-shadow: inset 0 1px 0 var(--accent-strong), 0 1px 2px rgb(0 0 0 / 0.45);
        }
        .rk-btn-primary-rect:hover:not(:disabled) { background: var(--accent-hover); }
        .rk-btn-primary-rect:disabled { opacity: 0.55; cursor: default; }

        .rk-approved-backdrop {
          position: fixed;
          inset: 0;
          pointer-events: auto;
          background: rgba(13, 16, 23, 0.9);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
        }
        .rk-approved-card {
          width: 100%;
          max-width: 420px;
          background: var(--surface);
          border: 1px solid var(--border-strong);
          border-radius: 8px;
          padding: 24px;
          box-shadow: var(--shadow-modal);
          display: flex;
          flex-direction: column;
          gap: 18px;
        }
        .rk-approved-top { display: flex; align-items: flex-start; gap: 14px; }
        .rk-seal {
          width: 38px;
          height: 38px;
          border-radius: 9999px;
          background: var(--safe-tint);
          border: 1px solid var(--safe-edge);
          color: var(--safe);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .rk-seal svg { width: 18px; height: 18px; }
        .rk-approved-heading {
          margin: 0 0 4px;
          font-size: 19px;
          font-weight: 500;
          letter-spacing: -0.01em;
          color: var(--text);
          line-height: 1.25;
        }
        .rk-approved-lead {
          margin: 0;
          font-size: 13.5px;
          color: var(--text-muted);
          line-height: 1.45;
        }
        .rk-approved-ledger {
          margin: 0;
          background: var(--canvas);
          border: 1px solid var(--border);
          border-radius: 5px;
          overflow: hidden;
        }
        .rk-ledger-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 8px 12px;
          border-bottom: 1px solid var(--border);
          font-size: 12.5px;
        }
        .rk-ledger-row:last-child { border-bottom: none; }
        .rk-ledger-key { color: var(--text-subtle); }
        .rk-ledger-val {
          font-family: var(--font-mono);
          font-size: 12px;
          color: var(--text);
          font-variant-numeric: tabular-nums;
        }
        .rk-ledger-val.is-safe {
          color: var(--safe);
          font-family: var(--font-sans);
          font-size: 12.5px;
          font-weight: 500;
        }
        .rk-approved-close {
          padding-top: 14px;
          border-top: 1px solid var(--border);
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .rk-approved-close-primary {
          margin: 0;
          font-size: 13.5px;
          font-weight: 500;
          color: var(--text);
        }
        .rk-approved-close-hint {
          margin: 0;
          font-size: 12.5px;
          color: var(--text-subtle);
        }

        .toast {
          position: fixed;
          right: 16px;
          bottom: 66px;
          pointer-events: none;
          background: var(--surface);
          color: var(--safe);
          border: 1px solid var(--safe-edge);
          border-radius: 6px;
          padding: 6px 12px;
          font-size: 12px;
          box-shadow: var(--shadow-lift);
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
          background: var(--surface);
          border: 1px solid var(--border-strong);
          border-radius: 8px;
          padding: 12px;
          box-shadow: var(--shadow-modal);
          display: none;
          flex-direction: column;
          gap: 8px;
        }
        .popover.open { display: flex; }
        .pop-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .pop-selector {
          font-family: var(--font-mono);
          font-size: 11px;
          color: var(--accent);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .pop-text {
          font-size: 11.5px;
          color: var(--text-muted);
          background: var(--canvas);
          border: 1px solid var(--border);
          border-radius: 5px;
          padding: 5px 8px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .pop-textarea {
          width: 100%;
          min-height: 76px;
          resize: vertical;
          background: var(--canvas);
          color: var(--text);
          border: 1px solid var(--border-field);
          border-radius: 5px;
          padding: 8px 10px;
          font-family: var(--font-sans);
          font-size: 13px;
          line-height: 1.4;
          outline: none;
        }
        .pop-textarea:focus { border-color: var(--accent); }
        .pop-error {
          display: none;
          font-size: 12px;
          color: var(--danger);
          background: rgba(251, 113, 133, 0.12);
          border: 1px solid rgba(251, 113, 133, 0.35);
          border-radius: 5px;
          padding: 6px 8px;
          line-height: 1.35;
        }
        .pop-error.visible { display: block; }
        .pop-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .pop-hint { font-size: 11px; color: var(--text-subtle); }
        .btn-row { display: flex; gap: 6px; }

        @media (max-width: 540px) {
          .rk-overlay-dock {
            right: 12px;
            left: 12px;
            bottom: 12px;
            max-width: none;
            justify-content: space-between;
            padding: 4px 4px 4px 10px;
            gap: 5px;
          }
          .rk-btn-select { padding: 0 9px; font-size: 12px; }
          .rk-select-full { display: none; }
          .rk-select-short { display: inline; }
          .rk-btn-ok { padding: 0 12px; font-size: 12px; }
          .rk-notice {
            right: 12px;
            left: 12px;
            bottom: 60px;
            width: auto;
            max-width: none;
          }
        }
      </style>

      <div class="highlight" part="highlight"></div>
      <div class="tooltip" part="tooltip"></div>
      <div class="toast" role="status" aria-live="polite"></div>

      <div class="rk-notice" role="alert" hidden>
        <div class="rk-notice-head">
          <svg class="rk-notice-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="8" cy="8" r="6.25"/>
            <path d="M8 5v3.5"/>
            <circle cx="8" cy="11.2" r="0.6" fill="currentColor" stroke="none"/>
          </svg>
          <div class="rk-notice-copy">
            <p class="rk-notice-title">Newer revision available</p>
            <p class="rk-notice-body">A newer revision is published. Open the latest revision before approving.</p>
          </div>
        </div>
        <div class="rk-notice-actions">
          <button type="button" class="rk-btn-secondary notice-dismiss-btn">Dismiss</button>
          <button type="button" class="rk-btn-primary-rect notice-open-btn">Open latest</button>
        </div>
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
            <button type="button" class="rk-btn-secondary cancel-btn">Cancel</button>
            <button type="button" class="rk-btn-primary-rect send-btn">Send</button>
          </div>
        </div>
      </div>

      <div class="rk-overlay-dock" role="toolbar" aria-label="Rekall mockup review">
        <div class="rk-identity" title="Session status">
          <span class="rk-dot" aria-hidden="true"></span>
          <span class="rk-code">Rekall</span>
        </div>
        <span class="rk-divider" aria-hidden="true"></span>
        <button type="button" class="rk-btn-select" title="Toggle element picker (Alt+Shift+C)">
          <svg class="rk-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3.5 2.5L12.5 7.2L8.4 8.6L7 12.7L3.5 2.5Z"/>
          </svg>
          <span class="rk-select-full">Select element</span>
          <span class="rk-select-short">Select</span>
        </button>
        <span class="rk-count" title="Comments sent">0</span>
        <span class="rk-divider" aria-hidden="true"></span>
        <button type="button" class="rk-btn-ok" title="Approve this mockup revision">
          <svg class="rk-icon ok-check-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3.5 8.5L6.5 11.5L12.5 4.75"/>
          </svg>
          <svg class="rk-spinner ok-spin-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true" hidden>
            <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-opacity="0.28" stroke-width="2"/>
            <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
          <span class="ok-label">OK</span>
        </button>
      </div>

      <div class="rk-approved-backdrop" role="status" aria-live="polite" hidden>
        <div class="rk-approved-card">
          <div class="rk-approved-top">
            <span class="rk-seal" aria-hidden="true">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4.5 10.5L8.2 14.2L15.5 6.2"/>
              </svg>
            </span>
            <div>
              <h2 class="rk-approved-heading">Mockup approved</h2>
              <p class="rk-approved-lead">This revision has been saved as the approved reference and handed back to your active session.</p>
            </div>
          </div>
          <div class="rk-approved-ledger">
            <div class="rk-ledger-row">
              <span class="rk-ledger-key">Task</span>
              <span class="rk-ledger-val approved-task"></span>
            </div>
            <div class="rk-ledger-row">
              <span class="rk-ledger-key">Revision</span>
              <span class="rk-ledger-val approved-rev"></span>
            </div>
            <div class="rk-ledger-row">
              <span class="rk-ledger-key">Comments saved</span>
              <span class="rk-ledger-val approved-comments">0</span>
            </div>
            <div class="rk-ledger-row">
              <span class="rk-ledger-key">Preview server</span>
              <span class="rk-ledger-val is-safe">Closed</span>
            </div>
          </div>
          <div class="rk-approved-close">
            <p class="rk-approved-close-primary">You can close this tab.</p>
            <p class="rk-approved-close-hint">Return to Rekall to watch the session claim the mockup step and build the next steps.</p>
          </div>
        </div>
      </div>
    `;

    const els = {
      host,
      highlight: shadow.querySelector('.highlight'),
      tooltip: shadow.querySelector('.tooltip'),
      toast: shadow.querySelector('.toast'),
      notice: shadow.querySelector('.rk-notice'),
      noticeTitle: shadow.querySelector('.rk-notice-title'),
      noticeBody: shadow.querySelector('.rk-notice-body'),
      noticeDismissBtn: shadow.querySelector('.notice-dismiss-btn'),
      noticeOpenBtn: shadow.querySelector('.notice-open-btn'),
      popover: shadow.querySelector('.popover'),
      popSelector: shadow.querySelector('.pop-selector'),
      popText: shadow.querySelector('.pop-text'),
      textarea: shadow.querySelector('.pop-textarea'),
      popError: shadow.querySelector('.pop-error'),
      cancelBtn: shadow.querySelector('.cancel-btn'),
      sendBtn: shadow.querySelector('.send-btn'),
      dock: shadow.querySelector('.rk-overlay-dock'),
      dot: shadow.querySelector('.rk-dot'),
      code: shadow.querySelector('.rk-code'),
      toggle: shadow.querySelector('.rk-btn-select'),
      selectFull: shadow.querySelector('.rk-select-full'),
      selectShort: shadow.querySelector('.rk-select-short'),
      count: shadow.querySelector('.rk-count'),
      okBtn: shadow.querySelector('.rk-btn-ok'),
      okCheckIcon: shadow.querySelector('.ok-check-icon'),
      okSpinIcon: shadow.querySelector('.ok-spin-icon'),
      okLabel: shadow.querySelector('.ok-label'),
      approvedBackdrop: shadow.querySelector('.rk-approved-backdrop'),
      approvedTask: shadow.querySelector('.approved-task'),
      approvedRev: shadow.querySelector('.approved-rev'),
      approvedComments: shadow.querySelector('.approved-comments'),
    };

    function isOwnNode(target) {
      return !target || target === host || (target instanceof Node && host.contains(target));
    }

    function isStale() {
      return state.publishedRevision !== pageRevision;
    }

    function syncControls() {
      const stale = isStale();
      els.dock.setAttribute('aria-busy', state.approving ? 'true' : 'false');
      els.toggle.disabled = state.approving;
      els.okBtn.disabled = state.approving || stale;
      els.okBtn.classList.toggle('is-busy', state.approving);
      els.okBtn.classList.toggle('is-disabled', !state.approving && stale);
      els.okBtn.setAttribute('aria-busy', state.approving ? 'true' : 'false');
      els.okCheckIcon.hidden = state.approving;
      els.okSpinIcon.hidden = !state.approving;
      els.okLabel.textContent = state.approving ? 'Approving…' : 'OK';
      els.okBtn.title = stale
        ? 'Open the latest revision before approving'
        : 'Approve this mockup revision';
    }

    function setSelectMode(enabled) {
      state.selectMode = enabled;
      els.toggle.classList.toggle('active', enabled);
      els.selectFull.textContent = enabled ? 'Picking…' : 'Select element';
      els.selectShort.textContent = enabled ? 'Pick…' : 'Select';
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

    function showNotice(title, body, showOpenLatest) {
      state.noticeDismissed = false;
      els.noticeTitle.textContent = title;
      els.noticeBody.textContent = body;
      els.noticeOpenBtn.hidden = !showOpenLatest;
      els.notice.hidden = false;
    }

    function hideNotice() {
      state.noticeDismissed = true;
      els.notice.hidden = true;
    }

    function renderStatus() {
      els.code.textContent = state.taskCode || 'Rekall';
      els.count.textContent = String(state.commentsSent);
      els.count.title = `${state.commentsSent} comment${state.commentsSent === 1 ? '' : 's'} sent`;
      els.dot.classList.toggle('live', state.hasLiveSession);
      syncControls();
    }

    function openCurrentRevision() {
      window.location.replace('/');
    }

    function showPublishedRevision() {
      if (state.approved) return;
      const stale = isStale();
      syncControls();
      if (stale && !state.selectedEl && !state.sending && !state.approving) {
        openCurrentRevision();
        return;
      }
      if (stale && !state.noticeDismissed) {
        showNotice(
          'Newer revision available',
          `Revision ${shortRev(state.publishedRevision)} is now published. Open the latest revision before approving.`,
          true
        );
      }
    }

    function showApprovedScreen(outcome) {
      state.approved = true;
      state.approving = false;
      if (state.pollTimer) {
        clearTimeout(state.pollTimer);
        state.pollTimer = null;
      }
      setSelectMode(false);
      closePopover();
      hideNotice();
      els.dock.hidden = true;
      els.approvedTask.textContent = outcome.taskCode || state.taskCode || 'Rekall';
      els.approvedRev.textContent = shortRev(outcome.revision || pageRevision);
      els.approvedComments.textContent = String(outcome.commentsSent ?? state.commentsSent);
      els.approvedBackdrop.hidden = false;
    }

    async function refreshStatus() {
      if (state.approved) return;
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
        if (!state.approved) {
          state.pollTimer = setTimeout(refreshStatus, 1500);
        }
      }
    }

    async function approveMockup() {
      if (state.approving || state.approved || isStale()) return;
      setSelectMode(false);
      closePopover();
      state.approving = true;
      els.notice.hidden = true;
      syncControls();
      try {
        const res = await fetch(APPROVE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ revision: pageRevision }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 409) {
          state.approving = false;
          const isNewer = typeof data.message === 'string' && data.message.toLowerCase().includes('newer');
          if (isNewer) {
            state.publishedRevision = 'newer';
          }
          syncControls();
          showNotice(
            isNewer ? 'Newer revision available' : 'Could not approve mockup',
            data.message || 'Approval was refused because a newer revision is published.',
            isNewer
          );
          return;
        }
        if (!res.ok) {
          state.approving = false;
          syncControls();
          showNotice(
            'Could not approve mockup',
            data.message || `Approval failed (${res.status}).`,
            false
          );
          return;
        }
        showApprovedScreen(data);
      } catch (err) {
        state.approving = false;
        syncControls();
        showNotice(
          'Could not approve mockup',
          err instanceof Error ? err.message : 'Failed to reach the Rekall mockup server.',
          false
        );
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
      if (state.sending || state.approving || state.approved || !state.selectedEl) return;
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
      els.noticeOpenBtn.disabled = true;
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
        els.noticeOpenBtn.disabled = false;
      }
    }

    els.noticeDismissBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideNotice();
    });

    els.noticeOpenBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openCurrentRevision();
    });

    els.toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.approving || state.approved) return;
      setSelectMode(!state.selectMode);
    });

    els.okBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      approveMockup();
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
        if (!state.selectMode || state.approving || state.approved || els.popover.classList.contains('open')) return;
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
        if (!state.selectMode || state.approving || state.approved) return;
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
      if (state.approved || state.approving) return;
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

    renderStatus();
    refreshStatus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
