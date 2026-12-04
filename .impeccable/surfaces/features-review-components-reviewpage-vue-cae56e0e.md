---
version: 1
slug: "features-review-components-reviewpage-vue-cae56e0e"
primary_target: "rekall-ui/src/features/review/components/ReviewPage.vue"
related_targets: []
---

# Review screen

Mode: Operate. A person clears the claims sessions handed in. Visual world is DESIGN.md's Night Ledger, unchanged.

## Direction contract

THESIS: The waiting list is where the person reads the evidence and decides. Only the open claim can be decided there.

OWN-WORLD: Night Ledger slate surfaces, hairlines, cyan anchors and one amber Accept key.

STORY: Identify the task before reading the step. Read its evidence, make a decision and keep a way back while the next claim opens.

FIRST VIEWPORT: Review and its total sit over one chronological ledger. The sticky header has the text filter, Previous and Next, and the last decision with Undo. An expanded claim carries the actions and evidence in the same row. The filter narrows the ledger without changing the total.

FORM: In-place review feed with an active evidence row. seed: seed:1eaf3fba339bbf69

FINISH: Verify decision, feedback, Undo and keyboard navigation at 1440px and 1024px.
