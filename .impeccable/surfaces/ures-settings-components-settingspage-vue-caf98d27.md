---
version: 1
slug: "ures-settings-components-settingspage-vue-caf98d27"
primary_target: "rekall-ui/src/features/settings/components/SettingsPage.vue"
related_targets: ["rekall-ui/src/features/settings/components/SettingsTree.vue","rekall-ui/src/features/settings/model/settings-section.ts"]
---

# Settings

Mode: Operate. A person looks for one setting, changes it and leaves. Visual world is DESIGN.md's Night Ledger, unchanged.

## Direction contract

THESIS: A page of Settings answers one question, and its name says which. Refuses the page that gathers unrelated panels under a broad name such as General or Data.

OWN-WORLD: Night Ledger as shipped: flat slate panels, hairlines, raised segmented keys, selects, state badges. Amber only on a repair, a switch that is on, the database in use, or a pause while it plays.

STORY: The reader finds the page in the tree, or by a word it answers to, reads one line on what it is for, and changes a value in place. "Saved" answers at the end of the title, always in the same spot.

GROUPS:
- Sessions, what a session runs with: Providers and models, Talk and dictation (only where the Mac can dictate or speak), Developer profile, Protections, Langfuse traces.
- Console, how this window behaves: Appearance, Review and notifications, Time and usage, Keyboard.
- Data, what is kept on disk: Database, Backups, Unused images.
- Reference: Help, with its topics under it while it is open, and About.

FIRST VIEWPORT: `/settings` opens Providers and models: the headline and its line, a full-width "All providers" panel (session provider, session view, MCP server), then a panel for each provider in two columns whose rows line up, one column when the pane is narrower than 940px. A setting sits where its reach is: what the providers share is said once.

FORM: A tree beside a pane of at most 1040px. A panel alone on its page has no title when it would only repeat the headline, and its rows reach the edges; a page with several titles each one, except one of a single row. A form with its own padding (Database, Backups, Langfuse traces) keeps it.

FINISH: Verify every page at 1440 and 900 pixels, the three former addresses (`general`, `data`, `voice`), a search by a word that is not in any name, "Saved" and a refused save, keyboard traversal, larger text and Reduced motion.
