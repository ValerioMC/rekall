---
version: 1
slug: "es-catalog-components-projectlistpage-vue-75f40c39"
primary_target: "rekall-ui/src/features/catalog/components/ProjectListPage.vue"
related_targets: ["rekall-ui/src/features/catalog/components/CompanyListPage.vue","rekall-ui/src/features/connection/components/ConnectionsPage.vue","rekall-ui/src/features/time/components/ReportPage.vue","rekall-ui/src/features/time/components/CalendarPage.vue","rekall-ui/src/features/settings/components/SettingsPage.vue"]
---

# Projects, Companies, Connections, Time and Settings

Mode: Operate. One person finds a company, project or connection, reads where time went and changes a setting. Visual world is DESIGN.md's Night Ledger, unchanged.

Scope: the Projects list, Companies, Connections, Report, Calendar and Settings screens. The single project page is outside it. Provider tokens belong to Time and have their design in the header menu's brief.

Approved mockup: `.impeccable/mocks/company-tree/index.html`, including sortable project columns, a settings search, tree status dots and previous and next day keys.

The project summary is at `/summary/:id`, since `/projects/:id` is the project page.

**All projects table (`/projects`):** Defaults to collapsible company bands (**By company**) ordered by waiting reviews and column sort, paired with a **Flat** toggle and status filter. Company headers step onto Raised Slate with a 2px `identityHue` left rail and bottom hairline, company mark, link, project count, a pulsing indigo session dot and the review roll-up as amber text, never a pill (the pill is for project rows); rows keep Slate Surface, inset keyboard focus rings, copyable cyan `AnchorChip`s in a column as wide as the longest anchor (a non-active project says its status in a caption under its name) (or company mark + name with a narrow-width caption in Flat view), soft-amber review pills, pulsing indigo session orbs, recessed canvas-well composition bars (`--color-filed` for done tasks), and verdigris archived titles above the Subtle Floor. Single-company panes (`/companies/:id`) share the same table ungrouped without band headers or delete actions. The pane's one amber key is **Review N** while anything waits (New project is then a plain key), and New project is amber only when nothing waits.

**Connections table (`/connections`):** Collapsible bands per kind in the shared kind order. Band headers step onto Raised Slate with the kind logo, name, count and a roll-up of failed checks, missing credentials and unshared connections. Rows keep Slate Surface with an inset focus ring, a Subtle stored-credential tick (state colour only for what waits on a person), company marks beside the names it is shared with or a yellow **Not shared** mark, and the companies under the name below 820px. Bands fold and rows glide on `--motion-*` tokens and land at once under Reduced motion.

## Direction contract

THESIS: The six screens are one shell, a tree that says what you can look at and a pane that shows it. Refuses per-screen headers, sub-tabs and a different layout on each screen.
OWN-WORLD: Night Ledger as shipped: flat slate, hairlines, 36px rows, one amber key, cyan anchors, state colour only on records.
STORY: The reader picks a node, reads its figures, and acts on it without leaving the shell.
FIRST VIEWPORT: Full console header; 296px tree on the left (All projects, companies with projects and review counts, Connections branch); pane with node heading and primary action, figure strip, projects table, shared connections table.
FORM: Company tree over one pane; Time uses a month picker and company filter as its tree, Settings its section list. seed: seed:7b438a62fbe95b1c
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
