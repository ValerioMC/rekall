---
version: 1
slug: "features-review-components-reviewpage-vue-cae56e0e"
primary_target: "rekall-ui/src/features/review/components/ReviewPage.vue"
related_targets:
  - "rekall-ui/src/features/review/components/ReviewClaimsPane.vue"
  - "rekall-ui/src/features/knowledge/components/KnowledgeReviewPane.vue"
---

# Review screen

Mode: Operate. A person clears task claims and proposed knowledge changes handed in by sessions without wading through one type to reach the other. Visual world is DESIGN.md's Night Ledger, unchanged.

Mockup: `.impeccable/mocks/review-split/index.html`

## Direction contract

THESIS: Review stays one section split into two `SubNav` tabs — **Claims** (`/review/:key?`) and **Knowledge** (`/review/knowledge`) — so each waiting list owns its viewport, toolbar, filter and primary action without stacking underneath the other.

OWN-WORLD: Night Ledger slate surfaces, hairlines, cyan anchors, tabular counts, and one amber key per active tab.

STORY: Open **Claims** to read the active claim's brief, checks, commits and deviations in place, decide it, and keep **Undo** reachable even after the last claim leaves. Switch to **Knowledge** (or jump straight from the header book badge when several projects wait) to scan waiting projects by company, stale or restructure cues, source tasks and pending change rows, then open a project's changes view to diff and settle them.

FIRST VIEWPORT:
- Sticky header holds **Review** (with combined waiting total when non-zero) over a route-backed `SubNav` (`Claims N` | `Knowledge M`, amber underline on the active tab, quiet tabular counts).
- **Claims** (`/review/:key?`): `Previous K` / `Next J` sit in `SubNav`'s trailing slot; the pane toolbar holds the filter input, `Oldest first`, and the last-decision `Undo U` bar. Only the open claim's **Accept** (`A`) button is amber; no knowledge section appears below the feed. Keyboard shortcuts (`J`, `K`, `A`, `S`, `U`) and `:key` URL sync stay strictly isolated to this tab.
- **Knowledge** (`/review/knowledge`): the pane toolbar holds the filter input (company, project, task code or change title) and waiting summary (`N waiting across M projects`). Each waiting project card pairs project title and company name with waiting count, restructure cue, `N out of date` badge, `task:` chips, compact pending-change preview rows, and `Review N changes` — amber `key-gold` on the first visible project card only, `key-slate` on the rest.
- **Empty and filtered states:**
  1. Claims empty with knowledge waiting: stays on `/review`, preserves the `Undo U` bar when present, shows `No claim waits for you.` and links to `/review/knowledge` (`Review N knowledge changes`).
  2. Knowledge empty with claims waiting: shows `No knowledge changes wait for you.` and links back to `/review` (`Review N claims`).
  3. Both empty: stamped green done seal with `Nothing waits for you.` and `Open the projects`.
  4. Filtered empty: `No reviews match your filter.` on Claims and `No knowledge changes match your filter.` on Knowledge, with a quiet clear action.

FORM: Split-tab review shell (`ReviewPage`) over an in-place claim ledger (`ReviewClaimsPane`) and a scannable project knowledge ledger (`KnowledgeReviewPane`). seed: seed:1eaf3fba339bbf69

FINISH: Verify both tabs, all five queue/filter states, decision/Undo flow, isolated keyboard shortcuts, and Reduced motion at `1440px` and `1024px`.
