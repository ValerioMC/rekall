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

## Direction contract

THESIS: Review gives Claims and Knowledge separate queues and the same project identity, so repeated task titles and changes have clear ownership.

OWN-WORLD: Night Ledger slate surfaces and hairlines, cyan task anchors, a shared project icon heading, and quiet aligned actions. Amber text marks Details on the selected row.

STORY: Filter Claims by company, project, task, step or anchor. Scan the matching projects and tasks by longest-waiting claim, move through them with J/K or Previous/Next, and open the selected claim in Plan with Enter. Accept an individual step from its row or confirm acceptance of the task’s claimed work from its header. Switch to Knowledge to inspect pending changes by project.

FIRST VIEWPORT:
- Review shows the combined waiting total over route-backed Claims and Knowledge tabs.
- Claims shows the project icon, name and company above task headings and copyable anchors. Each action has a fixed column. Below 39rem of task width, the step actions move below the row content. Task acceptance waits for unfinished steps to be claimed.
- Knowledge uses the same heading and ledger width. Waiting counts, restructure and stale cues, source task anchors, and pending change rows remain part of the list.
- Empty tabs link to the other queue when it has waiting work. Each filter has a clear action when it finds nothing.

FORM: Review shell over a project and task claims ledger and a project knowledge ledger.

FINISH: Verify both routes at regular and narrow widths, filter and empty states, keyboard traversal, larger text, and Reduced motion.
