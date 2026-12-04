---
version: 1
slug: "rekall-ui-src-components-console-appnavmenu-vue"
primary_target: "rekall-ui/src/components/console/AppNavMenu.vue"
related_targets: ["rekall-ui/src/model/nav-tab.ts","rekall-ui/src/features/time/components/TimePage.vue","rekall-ui/src/features/provider-report/components/ProviderReportPage.vue"]
---

# Header menu and the pages behind it

Mode: Operate. One person picks where to go from the header menu, then reads hours or provider tokens on the Time page. Visual world is DESIGN.md's Night Ledger, unchanged.

Scope: the header menu, its model, and the Time page, which takes in Provider report. Projects, Library, Review, Security and Settings screens do not change.

Approved mockup: `.impeccable/mocks/section-menu/index.html`.

## Settled

- One menu row per page, six rows, no headings; Review and Settings stay in the menu.
- Provider report is a branch of the Time tree, not a view tab.
- A page owns the routes of all its views, so the menu key names the page. Addresses stay as they are.
- The search palette still finds every view by name.
- The menu key wears only the risk count (advisories); the review count lives once, in the status capsule's amber segment, and each count also rides on its menu row. The sum is in the key's accessible name.

## Direction contract

THESIS: The menu lists places, one row each; what is inside a place is chosen inside it. Refuses a menu that offers three rows for one screen.
OWN-WORLD: Night Ledger as shipped: flat slate, hairlines, 36px rows, amber for here, count badges only for review and advisories.
STORY: The reader opens the menu, reads what each page holds, goes there, and picks the view in the page's own tree or tabs.
FIRST VIEWPORT: 308px menu under its key; each row an icon, the page name, one line of contents and its count; a hairline before Settings; the page on screen raised.
FORM: Extension of the existing shell. Time tree: Hours and Provider tokens on top; under Provider tokens a Week, Month, Year control, All time and the periods. All time shows figures, a by-provider table and the by-period ledger; a period shows figures, by provider and its tasks. seed: none (extension, no roll)
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
