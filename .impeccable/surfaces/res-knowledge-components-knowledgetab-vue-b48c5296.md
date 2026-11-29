---
version: 1
slug: "res-knowledge-components-knowledgetab-vue-b48c5296"
primary_target: "rekall-ui/src/features/knowledge/components/KnowledgeTab.vue"
related_targets: ["rekall-ui/src/features/catalog/components/ProjectDetailPage.vue"]
---

# Project Knowledge tab

Mode: Operate (the page reader inside it is Read). A developer looks up how a part of a project works and where to see it, and decides what sessions propose to add. Visual world is DESIGN.md's Night Ledger, unchanged. Mockup: `.impeccable/mocks/knowledge/index.html`. Task RV-228.

## Direction contract

THESIS: The coordinates sit in the margin: a page reads as prose and where to look is a ruled column beside it. Refuses separate Pages and Components tabs and session-budget meters above the text.
OWN-WORLD: Night Ledger as shipped: slate surfaces, hairlines, one amber thing per screen, cyan only on anchors, state colours only on change states and diffs.
STORY: The reader finds the dashboard in one filter, reads why a change is proposed, and accepts or rejects it beside its before and after.
FIRST VIEWPORT: Project tabs over a 264px rail (Where to find it, Waiting changes, pages by area, components, upkeep at the foot) and one pane: the page with its entries column.
FORM: Rail with routed entries over one pane; one direction pinned by the step. seed: none (unavailable)
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
