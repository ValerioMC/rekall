(() => {
  const { PROJECT_ROOT, AREAS, COMPONENTS, relPath, parentGroupKey, componentDocHtml } = window.MOCK_DATA;

  const ICONS = {
    menu: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 4h11M2.5 8h11M2.5 12h11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
    left: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10 3.5 5.5 8 10 12.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    right: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    chevDown: `<svg class="chev" width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    chevRight: `<svg class="row-chev" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m6 4 4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    up: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 10 4-4 4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    down: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    plus: `<svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 2.5v9M2.5 7h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
    search: `<svg class="search-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm3.6-1.4L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`,
    close: `<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    pin: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 14s4.5-4.2 4.5-8a4.5 4.5 0 0 0-9 0c0 3.8 4.5 8 4.5 8Zm0-6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`,
    changes: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.5 3.5v9M4.5 5.5c0 2 7 1 7 4v3M11.5 4.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM4.5 14a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    cube: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 1.8 13.8 5v6L8 14.2 2.2 11V5ZM2.2 5 8 8.2 13.8 5M8 8.2v6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    folder: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.4 1.5h4.6A1.5 1.5 0 0 1 14 6v5.5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5v-7Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`,
    page: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 2.5h5.5L13 6v7.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M9.5 2.5V6H13" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`,
    scan: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 5V2.5H5M11 2.5h2.5V5M13.5 11v2.5H11M5 13.5H2.5V11M5 8h6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    restructure: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 4.5h7M2.5 8h11M2.5 11.5h5M11.5 3l2 1.5-2 1.5M9.5 10l2 1.5-2 1.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    history: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8a5 5 0 1 1 1.5 3.6M3 5v3h3M8 5.5V8l2 1.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    more: `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3.5" cy="8" r="1.2"/><circle cx="8" cy="8" r="1.2"/><circle cx="12.5" cy="8" r="1.2"/></svg>`,
    claude: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2v12M2 8h12M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`
  };

  const OPTION_NOTES = {
    A: "Option A: Pinned Components row beside Where to find it & Changes -> full-pane ledger + jump switcher in detail. Rail scroll stays 100% Pages.",
    B: "Option B: Segmented Pages | Components switch inside Knowledge rail -> zero scroll clash, instant 1-click component switching in the 264px rail.",
    C: "Option C: Dedicated Components tab in Project SubNav -> full folder tree rail + folder-scoped ledger/detail, leaving Knowledge solely for Pages."
  };

  const state = {
    option: "A", // "A" | "B" | "C"
    scenario: "heavy", // "heavy" | "small" | "empty"
    projectTab: "knowledge", // "knowledge" | "components" (used by Option C)

    // Active view inside Knowledge (or Components tab)
    view: "components", // "components" | "component" | "page"
    selectedComponentId: "c-billing",
    selectedPageId: "p-overview",
    selectedFolderScope: null, // null = all folders (Option C)

    // Option B rail mode
    railMode: "components", // "pages" | "components"

    // Ledger controls
    query: "",
    docFilter: "all", // "all" | "summary-only"
    layout: "grouped", // "grouped" | "flat"
    collapsedGroups: new Set(),
    collapsedAreas: new Set(),
    railOpenGroups: new Set(["services"]),

    // Detail & composer state
    editorMode: "read", // "read" | "write"
    composing: false,
    draftFolder: "",
    draftName: "",
    draftSummary: "",
    jumpOpen: false,
    jumpQuery: "",

    // User-added components during preview
    addedComponents: [],
    toast: null
  };

  let toastTimer = null;
  function showToast(msg) {
    state.toast = msg;
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      state.toast = null;
      el.hidden = true;
    }, 2400);
  }

  function esc(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function currentAreas() {
    if (state.scenario === "small") {
      return [
        { ...AREAS[0], pages: AREAS[0].pages.slice(0, 2) },
        { ...AREAS[1], pages: AREAS[1].pages.slice(0, 2) }
      ];
    }
    return AREAS;
  }

  function currentPages() {
    return currentAreas().flatMap((a) => a.pages.map((p) => ({ ...p, area: a.title })));
  }

  function currentComponents() {
    let base = COMPONENTS;
    if (state.scenario === "small") base = COMPONENTS.slice(0, 3);
    if (state.scenario === "empty") base = [];
    return [...state.addedComponents, ...base];
  }

  function groupComponents(list) {
    const byParent = new Map();
    for (const c of list) {
      const key = parentGroupKey(c.folder);
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key).push(c);
    }
    const groups = [];
    const lone = [];
    for (const [key, members] of byParent) {
      if (members.length > 1) {
        groups.push({
          key,
          label: key === "." ? "Project root" : `${key}/`,
          isMono: key !== ".",
          members
        });
      } else {
        lone.push({ component: members[0], where: key === "." ? "root" : key });
      }
    }
    return { groups, lone };
  }

  function matchesQuery(comp, q) {
    const wanted = q.trim().toLowerCase();
    if (!wanted) return true;
    return [comp.name, relPath(comp.folder), comp.summary].some((s) => s.toLowerCase().includes(wanted));
  }

  function filteredComponents(scopeFolder = null) {
    return currentComponents().filter((c) => {
      if (scopeFolder !== null) {
        const key = parentGroupKey(c.folder);
        if (scopeFolder === "__lone__") {
          const grouped = groupComponents(currentComponents());
          if (!grouped.lone.some((l) => l.component.id === c.id)) return false;
        } else if (key !== scopeFolder) {
          return false;
        }
      }
      if (state.docFilter === "summary-only" && c.hasDoc) return false;
      return matchesQuery(c, state.query);
    });
  }

  function renderSubNav() {
    const comps = currentComponents();
    const tabs = [
      { id: "tasks", label: "Tasks", count: 14 },
      { id: "blueprint", label: "Blueprint" },
      { id: "knowledge", label: "Knowledge", count: 2, hot: true }
    ];
    if (state.option === "C") {
      tabs.push({ id: "components", label: "Components", count: comps.length || undefined });
    }
    tabs.push(
      { id: "diagrams", label: "Diagrams", count: 6 },
      { id: "deployment", label: "Deployment", count: 2 },
      { id: "connections", label: "Connections", count: 3 },
      { id: "settings", label: "Settings" }
    );

    const activeTab = state.option === "C" ? state.projectTab : "knowledge";

    return `<nav class="subnav" aria-label="Project pages">
      ${tabs
        .map((t) => {
          const isInteractive = t.id === "knowledge" || t.id === "components";
          const current = t.id === activeTab;
          const countHtml =
            t.count !== undefined
              ? `<span class="subnav-count ${t.hot && !current ? "hot" : ""}">${t.count}</span>`
              : "";
          return `<button type="button" class="subnav-item" ${current ? 'aria-current="page"' : ""} data-action="${isInteractive ? "switch-project-tab" : "noop-tab"}" data-tab="${t.id}">
            ${t.label}${countHtml}
          </button>`;
        })
        .join("")}
    </nav>`;
  }

  function renderPagesRailList() {
    const areas = currentAreas();
    return `
      <div class="rail-section-head">
        <div class="rail-section-head-row">
          <h2 class="rail-section-title">Pages <span class="rail-count">${currentPages().length}</span></h2>
          <button type="button" class="btn sm" data-action="toast" data-msg="Opens New page / New area / Scan folder menu">${ICONS.plus} New</button>
        </div>
      </div>
      ${areas
        .map((area) => {
          const open = !state.collapsedAreas.has(area.id);
          return `<section class="rail-area" aria-label="${esc(area.title)}">
            <button type="button" class="rail-area-btn" aria-expanded="${open}" data-action="toggle-area" data-id="${area.id}">
              ${ICONS.chevDown}
              <span class="area-label">${esc(area.title)}</span>
              <span class="rail-count">${area.pages.length}</span>
            </button>
            ${
              open
                ? `<div class="rail-tree-children">
                    ${area.pages
                      .map((p) => {
                        const active = state.view === "page" && state.selectedPageId === p.id && state.projectTab === "knowledge";
                        return `<button type="button" class="rail-page-row ${active ? "active" : ""}" data-action="open-page" data-id="${p.id}">
                          <span class="label">${esc(p.title)}</span>
                          ${p.changed ? `<span class="active-dot" title="Waiting change"></span>` : ""}
                        </button>`;
                      })
                      .join("")}
                  </div>`
                : ""
            }
          </section>`;
        })
        .join("")}
    `;
  }

  function renderComponentsRailList() {
    const comps = currentComponents();
    const listed = comps.filter((c) => matchesQuery(c, state.query));
    const grouped = groupComponents(listed);
    const filtering = state.query.trim() !== "";
    const anyOpen = grouped.groups.some((g) => filtering || state.railOpenGroups.has(g.key));

    return `
      <div class="rail-section-head">
        <div class="rail-section-head-row">
          <h2 class="rail-section-title">Components <span class="rail-count">${filtering ? `${listed.length} of ${comps.length}` : comps.length}</span></h2>
          <div style="display:flex;align-items:center;gap:2px">
            ${
              grouped.groups.length > 1 && !filtering
                ? `<button type="button" class="btn ghost sm" style="height:26px;padding:0 7px;font-size:var(--text-caption)" data-action="rail-fold-all">${anyOpen ? "Fold all" : "Open all"}</button>`
                : ""
            }
            <button type="button" class="btn ghost icon-only" title="Add component" aria-label="Add component" data-action="open-composer">${ICONS.plus}</button>
          </div>
        </div>
        ${
          comps.length >= 4
            ? `<div class="search-box" style="max-width:none">
                ${ICONS.search}
                <input id="rail-comp-filter" class="field sm" type="search" value="${esc(state.query)}" placeholder="Filter components" data-input="query" autocomplete="off" spellcheck="false" />
                ${state.query ? `<button type="button" class="clear-btn" aria-label="Clear filter" data-action="clear-query">${ICONS.close}</button>` : ""}
              </div>`
            : ""
        }
      </div>
      ${
        comps.length === 0
          ? `<p style="padding:8px 10px;font-size:var(--text-small);color:var(--text-subtle)">None recorded yet.</p>`
          : listed.length === 0
          ? `<p style="padding:8px 10px;font-size:var(--text-small);color:var(--text-subtle)">No match for “${esc(state.query.trim())}”.</p>`
          : grouped.groups.length === 1 && grouped.lone.length === 0
          ? `<div style="display:flex;flex-direction:column;gap:1px">
              ${grouped.groups[0].members
                .map((c) => renderRailComponentRow(c, ""))
                .join("")}
            </div>`
          : `
            ${grouped.groups
              .map((g) => {
                const open = filtering || state.railOpenGroups.has(g.key);
                const holdsSelected = !open && g.members.some((c) => c.id === state.selectedComponentId && state.view === "component");
                return `<section class="rail-area" aria-label="${esc(g.label)}">
                  <button type="button" class="rail-area-btn ${holdsSelected ? "has-selected" : ""}" aria-expanded="${open}" data-action="toggle-rail-group" data-key="${esc(g.key)}">
                    ${ICONS.chevDown}
                    <span class="area-label ${g.isMono ? "mono" : ""}" style="font-size:var(--text-caption)">${esc(g.label)}</span>
                    <span class="rail-count">${g.members.length}</span>
                  </button>
                  ${
                    open
                      ? `<div class="rail-tree-children">
                          ${g.members.map((c) => renderRailComponentRow(c, "")).join("")}
                        </div>`
                      : ""
                  }
                </section>`;
              })
              .join("")}
            ${
              grouped.lone.length
                ? `<div class="rail-lone-divider">
                    ${grouped.lone.map(({ component, where }) => renderRailComponentRow(component, where)).join("")}
                  </div>`
                : ""
            }
          `
      }
    `;
  }

  function renderRailComponentRow(c, hint) {
    const active = state.view === "component" && state.selectedComponentId === c.id;
    return `<button type="button" class="rail-page-row ${active ? "active" : ""}" title="${esc(c.summary)}" data-action="open-component" data-id="${c.id}">
      ${ICONS.cube}
      <span class="label">${esc(c.name)}</span>
      ${hint ? `<span class="hint">${esc(hint)}</span>` : ""}
    </button>`;
  }

  function renderUpkeepFooter() {
    return `<div class="rail-footer">
      <div class="coverage-line">14 of 18 worked tasks read</div>
      <div class="trough" role="progressbar" aria-label="Tasks read" aria-valuemin="0" aria-valuemax="18" aria-valuenow="14">
        <div class="trough-fill"></div>
      </div>
      <div class="upkeep-actions">
        <button type="button" class="btn sm" data-action="toast" data-msg="Starts a session to scan unread tasks">${ICONS.scan} Scan tasks</button>
        <button type="button" class="btn sm" data-action="toast" data-msg="Starts a restructure check across pages">${ICONS.restructure} Restructure</button>
      </div>
    </div>`;
  }

  function renderKnowledgeRail() {
    const comps = currentComponents();
    const pagesCount = currentPages().length;
    const inComponents = state.view === "components" || state.view === "component";

    return `<nav class="rail" aria-label="Knowledge base">
      <div class="rail-top-group">
        <button type="button" class="rail-row pinned" data-action="toast" data-msg="Opens Where to find it (14 entries)">
          ${ICONS.pin}
          <span class="label">Where to find it</span>
          <span class="rail-count">14</span>
        </button>
        <button type="button" class="rail-row pinned" data-action="toast" data-msg="Opens waiting Knowledge changes (2)">
          ${ICONS.changes}
          <span class="label">Changes</span>
          <span class="rail-count-pill">2</span>
        </button>
        ${
          state.option === "A"
            ? `<button type="button" class="rail-row pinned ${inComponents ? "active" : ""}" ${inComponents ? 'aria-current="page"' : ""} data-action="open-components-ledger">
                ${ICONS.cube}
                <span class="label">Components</span>
                <span class="rail-count">${comps.length}</span>
              </button>`
            : ""
        }
      </div>

      ${
        state.option === "B"
          ? `<div class="rail-segment" role="group" aria-label="Knowledge rail view">
              <button type="button" aria-pressed="${state.railMode === "pages"}" data-action="set-rail-mode" data-mode="pages">
                Pages <span class="seg-count">${pagesCount}</span>
              </button>
              <button type="button" aria-pressed="${state.railMode === "components"}" data-action="set-rail-mode" data-mode="components">
                Components <span class="seg-count">${comps.length}</span>
              </button>
            </div>`
          : ""
      }

      <div class="rail-scroll">
        ${state.option === "B" && state.railMode === "components" ? renderComponentsRailList() : renderPagesRailList()}
      </div>

      ${renderUpkeepFooter()}
    </nav>`;
  }

  function renderDedicatedComponentsRail() {
    const comps = currentComponents();
    const grouped = groupComponents(comps);
    const inAll = state.view === "components" && state.selectedFolderScope === null;

    return `<nav class="rail" aria-label="Project components">
      <div class="rail-top-group">
        <button type="button" class="rail-row pinned ${inAll ? "active" : ""}" data-action="scope-folder" data-folder="">
          ${ICONS.cube}
          <span class="label">All components</span>
          <span class="rail-count">${comps.length}</span>
        </button>
      </div>

      <div class="rail-scroll">
        <div class="rail-section-head">
          <div class="rail-section-head-row" style="padding-left:6px">
            <h2 class="rail-section-title">Folders</h2>
          </div>
        </div>
        ${
          comps.length === 0
            ? `<p style="padding:8px 10px;font-size:var(--text-small);color:var(--text-subtle)">No folders scanned yet.</p>`
            : `
              ${grouped.groups
                .map((g) => {
                  const open = state.railOpenGroups.has(g.key);
                  const folderSelected = state.view === "components" && state.selectedFolderScope === g.key;
                  return `<section class="rail-area">
                    <div style="display:flex;align-items:center;gap:2px">
                      <button type="button" class="btn ghost icon-only" style="width:22px;height:28px" aria-expanded="${open}" aria-label="Toggle ${esc(g.label)}" data-action="toggle-rail-group" data-key="${esc(g.key)}">
                        ${ICONS.chevDown}
                      </button>
                      <button type="button" class="rail-row ${folderSelected ? "active" : ""}" style="min-height:28px;padding:3px 8px;gap:7px" data-action="scope-folder" data-folder="${esc(g.key)}">
                        ${ICONS.folder}
                        <span class="label ${g.isMono ? "mono" : ""}" style="font-size:var(--text-caption)">${esc(g.label)}</span>
                        <span class="rail-count">${g.members.length}</span>
                      </button>
                    </div>
                    ${
                      open
                        ? `<div class="rail-tree-children" style="margin-left:18px">
                            ${g.members.map((c) => renderRailComponentRow(c, "")).join("")}
                          </div>`
                        : ""
                    }
                  </section>`;
                })
                .join("")}
              ${
                grouped.lone.length
                  ? `<div class="rail-lone-divider">
                      <button type="button" class="rail-row ${state.view === "components" && state.selectedFolderScope === "__lone__" ? "active" : ""}" style="min-height:28px;padding:3px 10px;gap:7px" data-action="scope-folder" data-folder="__lone__">
                        ${ICONS.folder}
                        <span class="label" style="font-size:var(--text-caption)">Other folders</span>
                        <span class="rail-count">${grouped.lone.length}</span>
                      </button>
                    </div>`
                  : ""
              }
            `
        }
      </div>

      <div class="rail-footer">
        <div class="upkeep-actions">
          <button type="button" class="btn sm" data-action="toast" data-msg="Scans repository folders for components">${ICONS.scan} Scan folder</button>
          <button type="button" class="btn sm" data-action="open-composer">${ICONS.plus} Add</button>
        </div>
      </div>
    </nav>`;
  }

  function renderComposerBand() {
    const suggested = state.draftFolder.trim().split("/").filter(Boolean).at(-1) || "The folder’s name";
    return `<div class="composer-band">
      <form class="composer-form" data-form="add-component">
        <div class="composer-field">
          <label for="new-comp-folder">Folder</label>
          <input id="new-comp-folder" class="field sm mono" type="text" value="${esc(state.draftFolder)}" placeholder="/Users/valerio/work/vega/services/notifier" data-input="draftFolder" autocomplete="off" spellcheck="false" />
        </div>
        <div class="composer-field">
          <label for="new-comp-name">Name</label>
          <input id="new-comp-name" class="field sm" type="text" value="${esc(state.draftName)}" placeholder="${esc(suggested)}" data-input="draftName" autocomplete="off" />
        </div>
        <div class="composer-field span-2">
          <label for="new-comp-summary">Summary</label>
          <textarea id="new-comp-summary" class="field" rows="2" placeholder="What this component owns, in one or two sentences. Every session loading the project carries this." data-input="draftSummary">${esc(state.draftSummary)}</textarea>
        </div>
        <div class="composer-actions">
          <button type="button" class="btn ghost sm" data-action="close-composer">Cancel</button>
          <button type="submit" class="btn primary sm" ${state.draftFolder.trim() ? "" : "disabled"}>Add component</button>
        </div>
      </form>
    </div>`;
  }

  function renderComponentsLedger(scopeFolder = null) {
    const allInScope = currentComponents().filter((c) => {
      if (scopeFolder === null) return true;
      if (scopeFolder === "__lone__") {
        const grouped = groupComponents(currentComponents());
        return grouped.lone.some((l) => l.component.id === c.id);
      }
      return parentGroupKey(c.folder) === scopeFolder;
    });
    const summaryOnlyCount = allInScope.filter((c) => !c.hasDoc).length;
    const listed = filteredComponents(scopeFolder);
    const grouped = groupComponents(listed);
    const folderCount = new Set(allInScope.map((c) => parentGroupKey(c.folder))).size;
    const filtering = state.query.trim() !== "" || state.docFilter !== "all";

    const showGrouped = state.layout === "grouped" && scopeFolder === null && (grouped.groups.length > 1 || (grouped.groups.length === 1 && grouped.lone.length > 0));
    const bandKeys = [...grouped.groups.map((g) => g.key), ...(grouped.lone.length ? ["__lone__"] : [])];
    const anyBandOpen = bandKeys.some((k) => !state.collapsedGroups.has(k));

    const heading =
      scopeFolder === null
        ? "Components"
        : scopeFolder === "__lone__"
        ? "Other folders"
        : scopeFolder === "."
        ? "Project root"
        : `${scopeFolder}/`;

    const countText =
      allInScope.length === 0
        ? "None recorded"
        : scopeFolder === null
        ? `${allInScope.length} ${allInScope.length === 1 ? "component" : "components"} · ${folderCount} ${folderCount === 1 ? "folder" : "folders"}`
        : `${allInScope.length} ${allInScope.length === 1 ? "component" : "components"}`;

    return `<section class="pane" aria-label="Components">
      <header class="pane-header">
        <div class="ledger-head">
          <div>
            <div class="ledger-title-row">
              <h2 class="${scopeFolder && scopeFolder !== "__lone__" && scopeFolder !== "." ? "mono" : ""}">${esc(heading)}</h2>
              <span class="ledger-count">${countText}</span>
            </div>
            <p class="ledger-sub">Folders of the project a session reads: summaries load with every context, full pages open on demand.</p>
          </div>
          <div class="ledger-head-actions">
            <button type="button" class="btn sm" data-action="toast" data-msg="Launches a session to scan repository folders">${ICONS.scan} Scan folder</button>
            <button type="button" class="btn sm ${state.composing ? "" : "primary"}" data-action="open-composer">${ICONS.plus} Add component</button>
          </div>
        </div>

        ${
          allInScope.length > 0
            ? `<div class="ledger-toolbar">
                <div class="search-box">
                  ${ICONS.search}
                  <input id="ledger-comp-filter" class="field" type="search" value="${esc(state.query)}" placeholder="Filter by name, folder or summary" data-input="query" autocomplete="off" spellcheck="false" />
                  ${state.query ? `<button type="button" class="clear-btn" aria-label="Clear filter" data-action="clear-query">${ICONS.close}</button>` : ""}
                </div>
                ${
                  summaryOnlyCount > 0
                    ? `<div class="segmented-pills" role="group" aria-label="Documentation filter">
                        <button type="button" aria-pressed="${state.docFilter === "all"}" data-action="set-doc-filter" data-filter="all">All <span class="tabular" style="color:var(--text-subtle)">${allInScope.length}</span></button>
                        <button type="button" aria-pressed="${state.docFilter === "summary-only"}" data-action="set-doc-filter" data-filter="summary-only">Summary only <span class="tabular" style="color:var(--text-subtle)">${summaryOnlyCount}</span></button>
                      </div>`
                    : ""
                }
                <div class="toolbar-spacer" style="min-width:0"></div>
                ${
                  scopeFolder === null && allInScope.length > 3
                    ? `<div class="segmented-pills" role="group" aria-label="Layout">
                        <button type="button" aria-pressed="${state.layout === "grouped"}" data-action="set-layout" data-layout="grouped">By folder</button>
                        <button type="button" aria-pressed="${state.layout === "flat"}" data-action="set-layout" data-layout="flat">Flat</button>
                      </div>`
                    : ""
                }
                ${
                  showGrouped && !filtering
                    ? `<button type="button" class="btn ghost sm" data-action="toggle-all-bands">${anyBandOpen ? "Fold all" : "Open all"}</button>`
                    : ""
                }
              </div>`
            : ""
        }
      </header>

      <div class="pane-body">
        ${state.composing ? renderComposerBand() : ""}
        ${
          allInScope.length === 0
            ? `<div class="empty-state">
                <h3>No components recorded yet</h3>
                <p>Components tell sessions which folders own what in this repository. Scan the repository folder to discover modules automatically, or add one by hand.</p>
                <div class="empty-actions">
                  <button type="button" class="btn" data-action="toast" data-msg="Scans repository folders for components">${ICONS.scan} Scan folder</button>
                  <button type="button" class="btn primary" data-action="open-composer">${ICONS.plus} Add component</button>
                </div>
              </div>`
            : listed.length === 0
            ? `<div class="empty-state">
                <h3>No matching components</h3>
                <p>Nothing matched “${esc(state.query.trim())}”${state.docFilter === "summary-only" ? " among summary-only components" : ""}.</p>
                <div class="empty-actions">
                  <button type="button" class="btn sm" data-action="reset-filters">Clear filters</button>
                </div>
              </div>`
            : `
              <div class="ledger-columns-head" role="row">
                <span>Component</span>
                <span class="col-path">Folder</span>
                <span>Summary</span>
                <span class="col-right">Page · Updated</span>
              </div>
              ${
                showGrouped
                  ? `
                    ${grouped.groups.map((g) => renderFolderBand(g.key, g.label, g.isMono, g.members, filtering)).join("")}
                    ${
                      grouped.lone.length
                        ? renderFolderBand(
                            "__lone__",
                            "Other folders",
                            false,
                            grouped.lone.map((l) => l.component),
                            filtering
                          )
                        : ""
                    }
                  `
                  : `<div>${listed.map((c) => renderLedgerRow(c)).join("")}</div>`
              }
            `
        }
      </div>
    </section>`;
  }

  function renderFolderBand(key, label, isMono, members, filtering) {
    const open = filtering || !state.collapsedGroups.has(key);
    const missingDocs = members.filter((m) => !m.hasDoc).length;
    return `<section class="folder-band" aria-label="${esc(label)}">
      <button type="button" class="folder-band-head focus-inset" aria-expanded="${open}" data-action="toggle-band" data-key="${esc(key)}">
        ${ICONS.chevDown}
        ${ICONS.folder}
        <span class="folder-band-path ${isMono ? "" : "non-mono"}">${esc(label)}</span>
        <span class="folder-band-count">${members.length}</span>
        ${missingDocs > 0 ? `<span class="folder-band-meta">${missingDocs} summary only</span>` : ""}
      </button>
      ${open ? `<div>${members.map((c) => renderLedgerRow(c)).join("")}</div>` : ""}
    </section>`;
  }

  function renderLedgerRow(c) {
    const rel = relPath(c.folder);
    return `<button type="button" class="ledger-row focus-inset" data-action="open-component" data-id="${c.id}">
      <div class="ledger-name-cell">
        ${ICONS.cube}
        <div class="ledger-name-stack">
          <span class="ledger-name">${esc(c.name)}</span>
          <span class="ledger-mobile-path">${esc(rel)}</span>
        </div>
      </div>
      <span class="ledger-path" title="${esc(c.folder)}">${esc(rel)}</span>
      <span class="ledger-summary" title="${esc(c.summary)}">${esc(c.summary)}</span>
      <div class="ledger-meta-cell">
        ${c.hasDoc ? "" : `<span class="doc-tag summary-only">Summary only</span>`}
        <span>${esc(c.edited)}</span>
        ${ICONS.chevRight}
      </div>
    </button>`;
  }

  function renderComponentDetail() {
    const comps = currentComponents();
    const comp = comps.find((c) => c.id === state.selectedComponentId) || comps[0];
    if (!comp) return renderComponentsLedger(null);

    const idx = comps.findIndex((c) => c.id === comp.id);
    const prev = idx > 0 ? comps[idx - 1] : null;
    const next = idx < comps.length - 1 ? comps[idx + 1] : null;
    const rel = relPath(comp.folder);
    const parent = parentGroupKey(comp.folder);
    const parentLabel = parent === "." ? "Project root" : `${parent}/`;

    const showJumpBar = state.option === "A" || state.option === "C";
    const jumpList = comps.filter((c) => matchesQuery(c, state.jumpQuery));
    const jumpGrouped = groupComponents(jumpList);

    return `<section class="pane" aria-label="${esc(comp.name)}">
      <header class="pane-header">
        ${
          showJumpBar
            ? `<div class="detail-crumb-bar">
                <div class="crumb-left">
                  <button type="button" class="crumb-back" data-action="back-to-ledger">
                    ${ICONS.left} Components
                  </button>
                  <span class="crumb-slash">/</span>
                  <span class="crumb-folder">${esc(parentLabel)}</span>
                  <span class="crumb-slash">/</span>
                  <span class="jump-wrap">
                    <button type="button" class="jump-trigger" aria-expanded="${state.jumpOpen}" data-action="toggle-jump">
                      <span>${esc(comp.name)}</span>
                      ${ICONS.chevDown}
                    </button>
                    ${
                      state.jumpOpen
                        ? `<div class="jump-popover" role="dialog" aria-label="Switch component">
                          <div class="jump-popover-search">
                            <input id="jump-comp-input" class="field sm" type="search" value="${esc(state.jumpQuery)}" placeholder="Jump to component..." data-input="jumpQuery" autocomplete="off" spellcheck="false" />
                          </div>
                          <div class="jump-popover-list">
                            ${
                              jumpList.length === 0
                                ? `<p style="padding:10px 8px;font-size:var(--text-small);color:var(--text-subtle)">No match.</p>`
                                : `
                                  ${jumpGrouped.groups
                                    .map(
                                      (g) => `<div class="jump-group-label">${esc(g.label)}</div>
                                        ${g.members
                                          .map(
                                            (m) => `<button type="button" class="jump-item ${m.id === comp.id ? "active" : ""}" data-action="jump-component" data-id="${m.id}">
                                              ${ICONS.cube}
                                              <span>${esc(m.name)}</span>
                                              ${m.hasDoc ? "" : `<span class="jump-path">summary</span>`}
                                            </button>`
                                          )
                                          .join("")}`
                                    )
                                    .join("")}
                                  ${
                                    jumpGrouped.lone.length
                                      ? `<div class="jump-group-label">Other folders</div>
                                        ${jumpGrouped.lone
                                          .map(
                                            ({ component: m, where }) => `<button type="button" class="jump-item ${m.id === comp.id ? "active" : ""}" data-action="jump-component" data-id="${m.id}">
                                              ${ICONS.cube}
                                              <span>${esc(m.name)}</span>
                                              <span class="jump-path">${esc(where)}</span>
                                            </button>`
                                          )
                                          .join("")}`
                                      : ""
                                  }
                                `
                            }
                          </div>
                        </div>`
                        : ""
                    }
                  </span>
                </div>
                <div class="crumb-pager">
                  <span class="crumb-index">${idx + 1} / ${comps.length}</span>
                  <button type="button" class="btn ghost icon-only" title="Previous component" aria-label="Previous component" ${prev ? `data-action="open-component" data-id="${prev.id}"` : "disabled"}>${ICONS.up}</button>
                  <button type="button" class="btn ghost icon-only" title="Next component" aria-label="Next component" ${next ? `data-action="open-component" data-id="${next.id}"` : "disabled"}>${ICONS.down}</button>
                </div>
              </div>`
            : ""
        }
        <div class="doc-head">
          <div style="min-width:0;flex:1">
            <h2>${esc(comp.name)}</h2>
            <div class="doc-meta">
              <span>Component</span>
              <span class="mono" title="${esc(comp.folder)}">${esc(rel)}</span>
              <span>Edited ${esc(comp.edited)}</span>
            </div>
          </div>
          <div class="doc-tools">
            <div class="mode-toggle" role="group" aria-label="Editor mode">
              <button type="button" aria-pressed="${state.editorMode === "read"}" data-action="set-editor-mode" data-mode="read">Read</button>
              <button type="button" aria-pressed="${state.editorMode === "write"}" data-action="set-editor-mode" data-mode="write">Write</button>
            </div>
            <button type="button" class="btn sm" data-action="toast" data-msg="Opens version history (4 revisions)">${ICONS.history} 4</button>
            <button type="button" class="btn ghost icon-only" aria-label="More component actions" data-action="toast" data-msg="Move up / down, Export, Delete component">${ICONS.more}</button>
          </div>
        </div>
      </header>

      <div class="pane-body">
        ${
          state.editorMode === "read"
            ? `<div class="doc-read-grid">
                <article class="doc-prose">${componentDocHtml(comp)}</article>
                ${
                  comp.hasDoc
                    ? `<aside class="doc-outline" aria-label="On this page">
                        <div class="doc-outline-title">On this page</div>
                        <a href="#sec-responsibilities">Responsibilities &amp; boundaries</a>
                        <a href="#sec-interfaces">Key interfaces</a>
                        <a href="#sec-run">Running &amp; testing locally</a>
                        <a href="#sec-changes">Where a change goes</a>
                      </aside>`
                    : ""
                }
              </div>`
            : `<div class="doc-write">
                <div class="composer-field">
                  <label>Folder</label>
                  <input class="field sm mono" type="text" value="${esc(comp.folder)}" />
                </div>
                <div class="composer-field">
                  <label>Summary</label>
                  <textarea class="field" rows="3">${esc(comp.summary)}</textarea>
                </div>
                <div class="composer-field">
                  <label>Description (Markdown)</label>
                  <textarea class="field mono" rows="10" style="font-size:var(--text-small)">## Responsibilities &amp; boundaries\n\nOwns all domain state inside \`${esc(rel)}\`.\n\n## Key interfaces\n\n- HTTP/gRPC health checks on \`/readyz\`\n- Pull consumer on NATS JetStream</textarea>
                </div>
              </div>`
        }
      </div>
    </section>`;
  }

  function renderPageDetail() {
    const pages = currentPages();
    const page = pages.find((p) => p.id === state.selectedPageId) || pages[0];
    return `<section class="pane" aria-label="${esc(page.title)}">
      <header class="pane-header">
        <div class="doc-head">
          <div style="min-width:0;flex:1">
            <h2>${esc(page.title)}</h2>
            <div class="doc-meta">
              <span>${esc(page.area)}</span>
              <span>Edited ${esc(page.edited)}</span>
              <span>2 entries</span>
            </div>
          </div>
          <div class="doc-tools">
            <button type="button" class="btn primary sm" data-action="toast" data-msg="Opens discussion session on this page">Discuss</button>
            <div class="mode-toggle" role="group" aria-label="Editor mode">
              <button type="button" aria-pressed="true">Read</button>
              <button type="button" aria-pressed="false" data-action="toast" data-msg="Switches page to Write mode">Write</button>
            </div>
            <button type="button" class="btn sm" data-action="toast" data-msg="Opens page revision history">${ICONS.history} 3</button>
          </div>
        </div>
      </header>
      <div class="pane-body">
        <div class="doc-read-grid">
          <article class="doc-prose">
            <p class="doc-lead">${esc(page.summary)}</p>
            ${page.headings
              .map(
                (h) => `<h3>${esc(h)}</h3>
                  <p>Documented guidance for <strong>${esc(page.title)}</strong>. Sessions load this page on demand whenever a task touches ${esc(page.area.toLowerCase())}, keeping context lean while preserving team conventions.</p>`
              )
              .join("")}
          </article>
          <aside class="doc-outline" aria-label="On this page">
            <div class="doc-outline-title">On this page</div>
            ${page.headings.map((h) => `<a href="#">${esc(h)}</a>`).join("")}
          </aside>
        </div>
      </div>
    </section>`;
  }

  function renderWorkspace() {
    if (state.option === "C" && state.projectTab === "components") {
      const rightPane =
        state.view === "component"
          ? renderComponentDetail()
          : renderComponentsLedger(state.selectedFolderScope);
      return `<div class="workspace-body">
        ${renderDedicatedComponentsRail()}
        ${rightPane}
      </div>`;
    }

    let rightPane;
    if (state.option === "A") {
      if (state.view === "components") rightPane = renderComponentsLedger(null);
      else if (state.view === "component") rightPane = renderComponentDetail();
      else rightPane = renderPageDetail();
    } else if (state.option === "B") {
      if (state.composing) {
        rightPane = `<section class="pane" aria-label="New component">
          <header class="pane-header"><div class="ledger-head"><div><h2>New component</h2><p class="ledger-sub">Add a folder of the project to the knowledge base.</p></div></div></header>
          <div class="pane-body">${renderComposerBand()}</div>
        </section>`;
      } else if (state.view === "component") {
        rightPane = renderComponentDetail();
      } else {
        rightPane = renderPageDetail();
      }
    } else {
      // Option C on Knowledge tab
      rightPane = renderPageDetail();
    }

    return `<div class="workspace-body">
      ${renderKnowledgeRail()}
      ${rightPane}
    </div>`;
  }

  function render() {
    const activeEl = document.activeElement;
    const focusId = activeEl && activeEl.id ? activeEl.id : null;
    const selStart = activeEl && "selectionStart" in activeEl ? activeEl.selectionStart : null;
    const selEnd = activeEl && "selectionEnd" in activeEl ? activeEl.selectionEnd : null;

    const root = document.getElementById("app");
    root.innerHTML = `
      <header class="app-bar">
        <div class="app-bar-left">
          <span class="nav-menu-key">${ICONS.menu} Projects</span>
          <div class="nav-arrows" aria-hidden="true"><span>${ICONS.left}</span><span>${ICONS.right}</span></div>
        </div>
        <div class="search-well" aria-hidden="true">
          <span class="rk-prefix">/rk</span>
          <span>Search projects, tasks, knowledge…</span>
          <span class="kbd">⌘K</span>
        </div>
        <div class="app-bar-right">
          <span class="provider-keycap" title="Claude Code">${ICONS.claude}</span>
          <div class="status-capsule">
            <span class="capsule-seg tabular">42%</span>
            <span class="capsule-seg tabular">Queue 0</span>
            <span class="capsule-seg review tabular">Review 2</span>
          </div>
        </div>
      </header>

      <main class="project-column">
        <div class="scope-bar">
          <div class="scope-left">
            <span class="company-mark" aria-hidden="true">V</span>
            <span class="scope-company">VFORGE</span>
            <span class="scope-sep">/</span>
            <h1 class="scope-project">Vega Platform</h1>
            <code class="anchor-chip">project:vega</code>
          </div>
          <div class="scope-meta">
            <span class="status-dot">Active</span>
            <span>Auto-commit on</span>
          </div>
        </div>

        ${renderSubNav()}
        ${renderWorkspace()}
      </main>

      <footer class="preview-bar" aria-label="Mockup controls">
        <div class="preview-group">
          <span class="preview-label">Design option</span>
          <div class="preview-switch" role="group" aria-label="Compare design options">
            <button type="button" aria-pressed="${state.option === "A"}" data-action="set-option" data-option="A"><span class="opt-letter">A</span> · Knowledge Ledger</button>
            <button type="button" aria-pressed="${state.option === "B"}" data-action="set-option" data-option="B"><span class="opt-letter">B</span> · Rail Switch</button>
            <button type="button" aria-pressed="${state.option === "C"}" data-action="set-option" data-option="C"><span class="opt-letter">C</span> · Dedicated Tab</button>
          </div>
        </div>

        <div class="preview-group">
          <span class="preview-label">Scale</span>
          <div class="preview-switch" role="group" aria-label="Data scale">
            <button type="button" aria-pressed="${state.scenario === "heavy"}" data-action="set-scenario" data-scenario="heavy">Heavy · 18p / 26c</button>
            <button type="button" aria-pressed="${state.scenario === "small"}" data-action="set-scenario" data-scenario="small">Small · 4p / 3c</button>
            <button type="button" aria-pressed="${state.scenario === "empty"}" data-action="set-scenario" data-scenario="empty">Empty · 0c</button>
          </div>
        </div>

        <span class="preview-note" title="${esc(OPTION_NOTES[state.option])}">${esc(OPTION_NOTES[state.option])}</span>
      </footer>
    `;

    if (focusId) {
      const nextEl = document.getElementById(focusId);
      if (nextEl) {
        nextEl.focus();
        if (selStart !== null && "setSelectionRange" in nextEl) {
          try { nextEl.setSelectionRange(selStart, selEnd); } catch (_) {}
        }
      }
    }
  }

  document.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (!target) {
      if (state.jumpOpen && !event.target.closest(".jump-popover")) {
        state.jumpOpen = false;
        render();
      }
      return;
    }

    const action = target.dataset.action;
    switch (action) {
      case "set-option": {
        const next = target.dataset.option;
        state.option = next;
        state.jumpOpen = false;
        state.composing = false;
        if (next === "A") {
          state.projectTab = "knowledge";
          state.view = "components";
        } else if (next === "B") {
          state.projectTab = "knowledge";
          state.railMode = "components";
          state.view = currentComponents().length ? "component" : "page";
        } else if (next === "C") {
          state.projectTab = "components";
          state.selectedFolderScope = null;
          state.view = "components";
        }
        render();
        break;
      }
      case "set-scenario": {
        state.scenario = target.dataset.scenario;
        state.addedComponents = [];
        state.query = "";
        state.docFilter = "all";
        state.selectedFolderScope = null;
        state.composing = false;
        const comps = currentComponents();
        if (comps.length > 0) {
          state.selectedComponentId = comps[0].id;
        }
        if (state.option === "B" && comps.length === 0) {
          state.view = "page";
        } else if (state.option !== "B" && state.view === "component" && comps.length === 0) {
          state.view = "components";
        }
        render();
        break;
      }
      case "switch-project-tab": {
        const tab = target.dataset.tab;
        state.projectTab = tab;
        state.composing = false;
        if (tab === "components") {
          state.view = "components";
          state.selectedFolderScope = null;
        } else if (tab === "knowledge") {
          state.view = "page";
        }
        render();
        break;
      }
      case "noop-tab":
        showToast("Unchanged project tab in this mockup");
        break;
      case "open-components-ledger":
      case "back-to-ledger":
        state.view = "components";
        state.jumpOpen = false;
        state.composing = false;
        render();
        break;
      case "open-component":
        state.view = "component";
        state.selectedComponentId = target.dataset.id;
        state.editorMode = "read";
        state.jumpOpen = false;
        state.composing = false;
        render();
        break;
      case "jump-component":
        state.view = "component";
        state.selectedComponentId = target.dataset.id;
        state.editorMode = "read";
        state.jumpOpen = false;
        state.jumpQuery = "";
        render();
        break;
      case "open-page":
        state.projectTab = "knowledge";
        state.view = "page";
        state.selectedPageId = target.dataset.id;
        state.jumpOpen = false;
        state.composing = false;
        render();
        break;
      case "set-rail-mode":
        state.railMode = target.dataset.mode;
        render();
        break;
      case "toggle-area": {
        const id = target.dataset.id;
        if (state.collapsedAreas.has(id)) state.collapsedAreas.delete(id);
        else state.collapsedAreas.add(id);
        render();
        break;
      }
      case "toggle-band": {
        const key = target.dataset.key;
        if (state.collapsedGroups.has(key)) state.collapsedGroups.delete(key);
        else state.collapsedGroups.add(key);
        render();
        break;
      }
      case "toggle-all-bands": {
        const grouped = groupComponents(filteredComponents(null));
        const keys = [...grouped.groups.map((g) => g.key), ...(grouped.lone.length ? ["__lone__"] : [])];
        const anyOpen = keys.some((k) => !state.collapsedGroups.has(k));
        if (anyOpen) keys.forEach((k) => state.collapsedGroups.add(k));
        else state.collapsedGroups.clear();
        render();
        break;
      }
      case "toggle-rail-group": {
        const key = target.dataset.key;
        if (state.railOpenGroups.has(key)) state.railOpenGroups.delete(key);
        else state.railOpenGroups.add(key);
        render();
        break;
      }
      case "rail-fold-all": {
        const grouped = groupComponents(currentComponents());
        const anyOpen = grouped.groups.some((g) => state.railOpenGroups.has(g.key));
        if (anyOpen) state.railOpenGroups.clear();
        else grouped.groups.forEach((g) => state.railOpenGroups.add(g.key));
        render();
        break;
      }
      case "scope-folder": {
        const folder = target.dataset.folder;
        state.selectedFolderScope = folder === "" ? null : folder;
        state.view = "components";
        state.composing = false;
        render();
        break;
      }
      case "set-doc-filter":
        state.docFilter = target.dataset.filter;
        render();
        break;
      case "set-layout":
        state.layout = target.dataset.layout;
        render();
        break;
      case "clear-query":
        state.query = "";
        render();
        break;
      case "reset-filters":
        state.query = "";
        state.docFilter = "all";
        render();
        break;
      case "open-composer":
        state.composing = true;
        if (state.option === "A" || state.option === "C") state.view = "components";
        render();
        document.getElementById("new-comp-folder")?.focus();
        break;
      case "close-composer":
        state.composing = false;
        state.draftFolder = "";
        state.draftName = "";
        state.draftSummary = "";
        render();
        break;
      case "toggle-jump":
        state.jumpOpen = !state.jumpOpen;
        state.jumpQuery = "";
        render();
        if (state.jumpOpen) document.getElementById("jump-comp-input")?.focus();
        break;
      case "set-editor-mode":
        state.editorMode = target.dataset.mode;
        render();
        break;
      case "toast":
        showToast(target.dataset.msg);
        break;
    }
  });

  document.addEventListener("input", (event) => {
    const field = event.target.dataset.input;
    if (!field) return;
    state[field] = event.target.value;
    render();
  });

  document.addEventListener("submit", (event) => {
    if (event.target.dataset.form !== "add-component") return;
    event.preventDefault();
    const folder = state.draftFolder.trim();
    if (!folder) return;
    const fallbackName = folder.split("/").filter(Boolean).at(-1) || folder;
    const name = state.draftName.trim() || fallbackName;
    const summary = state.draftSummary.trim() || "Added during mockup preview.";
    const created = {
      id: `c-added-${Date.now()}`,
      name,
      folder: folder.startsWith("/") ? folder : `${PROJECT_ROOT}/${folder}`,
      edited: "Just now",
      hasDoc: false,
      summary
    };
    state.addedComponents.unshift(created);
    state.composing = false;
    state.draftFolder = "";
    state.draftName = "";
    state.draftSummary = "";
    state.selectedComponentId = created.id;
    showToast(`Added component “${name}”`);
    render();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (state.jumpOpen) {
        state.jumpOpen = false;
        render();
      } else if (state.composing) {
        state.composing = false;
        render();
      }
    }
  });

  // Expose query-param boot for screenshot inspection (e.g. ?option=A&view=component&scenario=heavy)
  const params = new URLSearchParams(location.search);
  if (["A", "B", "C"].includes(params.get("option"))) {
    state.option = params.get("option");
    if (state.option === "B") {
      state.railMode = "components";
      state.view = "component";
    } else if (state.option === "C") {
      state.projectTab = "components";
      state.view = "components";
    }
  }
  if (["heavy", "small", "empty"].includes(params.get("scenario"))) {
    state.scenario = params.get("scenario");
  }
  if (["components", "component", "page"].includes(params.get("view"))) {
    state.view = params.get("view");
  }
  if (params.get("jump") === "1") {
    state.view = "component";
    state.jumpOpen = true;
  }

  render();
})();
