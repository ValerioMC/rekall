---
name: Rekall
description: A dark ledger for driving Claude Code sessions: amber for what you do next, cyan for what you copy, status colours only for the state of a record.
colors:
  canvas: "#0d1017"
  surface: "#151922"
  surface-raised: "#1d2330"
  surface-hover: "#262d3c"
  border: "#2a3243"
  border-strong: "#3b4558"
  border-field: "#5e6a82"
  text: "#f2f5f9"
  text-muted: "#a3acba"
  text-subtle: "#8c96a6"
  accent: "#eaa43c"
  accent-strong: "#ffd88e"
  accent-deep: "#a8651a"
  accent-ink: "#2b1804"
  anchor: "#55c9ea"
  anchor-strong: "#a9ecfa"
  session: "#8a90ff"
  session-strong: "#b4b9ff"
  safe: "#3ddc97"
  warn: "#f3c04a"
  danger: "#fb7185"
  filed: "#8fa89d"
  epic: "#a99bff"
typography:
  display:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "26px"
    fontWeight: 500
  heading:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "19px"
    fontWeight: 500
  title:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "15px"
    fontWeight: 600
  body:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
  small:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
  caption:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "11.5px"
    fontWeight: 500
  anchor:
    fontFamily: "Fira Code Variable, ui-monospace, monospace"
    fontSize: "11.5px"
    fontWeight: 400
rounded:
  key: "3px"
  control: "5px"
  card: "8px"
  full: "9999px"
spacing:
  row: "36px"
  control: "32px"
  header: "48px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 14px"
  button-secondary:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 14px"
  status-pill-review:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.full}"
    height: "22px"
    padding: "0 8px"
  anchor-chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.anchor}"
    rounded: "{rounded.key}"
  field:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: "32px"
  header-capsule:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-muted}"
    rounded: "{rounded.card}"
    height: "36px"
---

# Design System: Rekall

## Overview

**Creative North Star: "The Night Ledger"**

Rekall is a ledger kept at night beside a terminal. Everything is a row in a table that answers one question, what waits for me, and the screen is dark so it does not compete with the session next to it. Colour is rationed: brushed gold marks where you are and what you do next, a single cool cyan marks the strings you copy, and green, yellow and red mean the state of a record and nothing else. A screen is calm until something needs a person, and then exactly one thing is amber.

The density is that of a working tool: 13.5px body text on a 1.4 leading, 36px rows and 32px controls on a 4px rhythm, a header of 48px. Surfaces are flat: they climb out of a deep blue-slate canvas in small steps of tone and are separated by hairlines, with no gradient, inner shade or halo behind them. The product has a small amount of physical character (the gold tube that fills while a session works, the step seal that closes on acceptance, the pulse of the session orb) and all of it is state made visible, never decoration.

**Key Characteristics:**
- Dark only; flat blue-slate surfaces, with brushed gold and cyan as the only colour that is not a state.
- Three roles carry all colour: amber (here, next), cyan (anchors), status (record state).
- Tables and tabs over cards and panels; the status pill, the plan tube and the copy-anchor chip are the vocabulary every screen shares.
- Motion shows a state change or a session at work, and Reduced motion keeps every change.

## Colors

A blue-slate ground, warm gold for action, one cool cyan for anchors, and status colours held back for the state of a record.

### Primary
- **Brushed Gold** (#eaa43c): the selected tab's rule, the primary key, focus rings, the review count, the plan tube while a session works. Its lip (#ffd88e) and shade (#a8651a) build the metal gradient; ink on gold is #2b1804.

### Secondary
- **Anchor Cyan** (#55c9ea): `project:vega`, `task:RK-12` and every other string the product exists to hand you; nothing else is cyan. Strong (#a9ecfa) for the current chip.
- **Session Indigo** (#8a90ff, 4.9:1 on the hover surface): a session at work and the work it handed in: the orb, the running comet, the claimed check.

### Tertiary
- **Safe Green** (#3ddc97), **Warn Yellow** (#f3c04a), **Danger Rose** (#fb7185): only the state of a record or a risk. Danger is also a risk that exists whatever you do (a critical advisory), so it is not amber.
- **Filed Verdigris** (#8fa89d): work that is done and put away, an archive that has not gone dim.
- **Epic Periwinkle** (#a99bff): epics, always with the stacked glyph.

### Neutral
- **Deep Well** (#0d1017): the canvas. **Slate Surface** (#151922), **Raised Slate** (#1d2330) and **Hover Slate** (#262d3c): the climb of surfaces.
- **Hairline** (#2a3243) and **Strong Hairline** (#3b4558): borders; **Field Edge** (#5e6a82) is the edge of anything you type into, 3:1 against its well.
- **Text** (#f2f5f9), **Muted** (#a3acba), **Subtle** (#8c96a6): 17.4:1, 8.3:1 and 6.4:1 on the canvas. Subtle is the floor for small chrome and is never faded further.

### Named Rules
**The One Amber Rule.** On any screen exactly one thing is asking to be done, and it is the amber one. The review count is the only amber segment of the header capsule.
**The Cyan Is Copyable Rule.** Cyan means an anchor you can paste after `/rk`. Do not use it for links, selection or decoration.
**The State Is Not Style Rule.** Green, yellow and red describe a record. They never decorate a chart series, a tab or a button.
**The Alarm Is Not A Count Rule.** Red marks a record that failed or a risk that exists whatever you do, never a sum of things that wait and never a chip repeated down a list. A standing hint (a folder not set, a credential not stored) is Muted text, not amber: amber is only what you do next.

## Typography

**Display and Body Font:** Fira Sans (with the system sans as fallback)
**Label and Anchor Font:** Fira Code Variable (with the system mono as fallback)

**Character:** One family designed together, so a page full of identifiers reads as one document: the interface speaks in Fira Sans and the strings you copy speak in Fira Code at the same proportions. Bundled, never fetched.

### Hierarchy
- **Hero** (34px): the one big figure on a screen, the tracked time.
- **Display** (26px, 500): a page's own figure or title where a page has one.
- **Heading** (19px, 500): the title of a screen or a section of Settings.
- **Title** (15px, 600): a card, a dialog, a panel.
- **Body** (13.5px, 400): rows, descriptions and prose; lines held near 65 to 75 characters in reading panes.
- **Small and Caption** (12.5px and 11.5px): meta, table headers and counts. Tab labels are Body. **Micro** (11px) is the floor, for kbd hints and counts, never prose; `code` and `kbd` are 0.92em of their line but never under it, and a company monogram keeps it at any size.
- **Anchor** (Fira Code, 11.5px to 12.5px): every anchor and code.

### Named Rules
**The Eight Steps Rule.** The scale has eight sizes and none between them; a bracketed pixel size is a bug and `design-tokens.spec.ts` fails on it.
**The Subtle Floor Rule.** Text never goes below Subtle in contrast, and an opacity modifier is never used to quieten it.

## Layout

Projects, Companies, Connections, Time and Settings are one shell: a tree that says what can be looked at and a pane that shows it. The tree is 296px, 248px under 1280px, with a find field at its top, or on Time the switch between **Hours** and **Provider tokens** over a month picker or a period list, its own scroll, and 64px kept clear under it for the dock. The pane (`pane-page`) fills the rest with 32px side padding and 20px between sections: a headline (mark, name, one line, actions), a figure strip, then titled blocks holding tables; Settings stops at 1040px. These screens carry the console header, with no screen title and no sub-navigation. A pane narrows its tables by its own width, dropping columns at 1060px and 820px; the provider tables drop theirs at 940px and 820px. The other screens are a title and a sub-navigation over a table, a list with a detail pane, or a queue beside a decision, centred or full width as each needs (`page-column`). Review fills its page column, so its lists end where the sub-navigation rule ends. Claims and Knowledge share one column grid (`review-columns`: a 32px gutter for the project mark and row glyphs, then 8rem, up to 22rem, the remainder, 6rem and 10rem) under a raised project heading with its icon, name, company and waiting count. **Review changes**, **Accept task** and **Accept step** fill the 10rem action column, so their edges line up. A claim row opens Plan for evidence and send-back when pressed; a chevron follows its title, and the selected row takes `selected-row` with an amber chevron. A Knowledge row shows the change’s kind, title, reason and source task. Below 64rem of list width the reason, or a claim’s facts, moves under the title; below 39rem rows stack and actions keep their width at the right. The first row of a project page is the scope bar: the project switcher as the page's title and what to know about it; the page's one action is the composer under it on a project's Tasks page. The header is one 48px row on a three-track grid (`auto minmax(0, 1fr) auto`) inside a named `header` container: on the left the history rocker, the navigation menu key and the project switcher; an open center track serving as drag-region breathing room on regular screens (search stays reachable via `⌘K`/`Ctrl+K`) and carrying the truncated title on custom catalog screens; and on the right the global dictation control on compatible Macs, the session provider keycap, the status capsule (account usage, run queue, review count and knowledge count) and the Tools capsule (or catalog actions). Rows are 36px and controls 32px on a 4px rhythm; a project's task ledger offers Comfortable and Compact. The header folds on `rem` container thresholds so 125% console text scale folds automatically: at `<= 84rem` the provider legend, queue step label and review `to review` suffix drop; at `<= 70rem` the project switcher folds, dictation drops the `into` prefix and trims its target width, usage dials tighten to 34px, and queue and knowledge condense to icon-only; at `<= 60rem` history arrows fold into the trail key and dictation condenses to a target status pip with a hover/focus popover (or persistent warning popover when no field is focused); at `<= 54rem` on Windows and `<= 48rem` everywhere secondary usage dials collapse into a `+N` overflow chip and the navigation menu folds to icon-only, and at `<= 48rem` the dictation Stop button condenses to an icon-only Stop square. There is no mobile layout.

A Settings page answers one question, and its name in the tree is its headline. The tree files the pages under Sessions, Console, Data and Reference. The headline carries one line that says what the page is for, in Subtle and at most 70 characters wide; Help and About have none. What the page announces ("Saved", or a refusal in Danger) appears at the right end of the title's own line, so nothing under it moves, and leaves by itself. A standing state, such as the Developer profile's badge, sits at the right of the headline. A panel alone on its page has no title when it would only repeat the headline, and its rows reach the panel's edges. Two panels or more each carry a title, except one of a single row, which its row already names. Rows that depend on a switch stay in place while it is off, disabled and with their name in Subtle.

## Elevation & Depth

Flat: tonal layering for structure, light only for state. Surfaces step up through slate and are separated by hairlines. A key or a card keeps a one-pixel lip and a contact shadow; only what floats over a page (a popover, a dialog) casts one.

### Shadow Vocabulary
- **Raised** (`0 1px 0 rgb(255 255 255 / 0.05), 0 6px 18px -6px rgb(0 0 0 / 0.6)`): a card or a panel standing on the canvas.
- **Key** (`0 1px 0 rgb(255 255 255 / 0.05), 0 1px 2px rgb(0 0 0 / 0.5)`): a pressable key over its one-pixel edge; pressed moves down a pixel.
- **Well** (`inset 0 2px 4px rgb(0 0 0 / 0.5), 0 1px 0 rgb(255 255 255 / 0.035)`): the trough a plan tube sits in. A field is no longer sunk.
- **Lift** (`0 1px 2px rgb(0 0 0 / 0.55), 0 10px 22px -8px rgb(0 0 0 / 0.65)`): a popover or dock.
- **Modal** (`0 40px 80px -24px rgb(0 0 0 / 0.9)`): dialogs and sheets.
- **Glow** (`0 0 28px -6px` in soft gold): the one halo, for a session at work.

### Named Rules
**The Flat Rule.** A surface is a tone and a hairline: never a gradient, an inner shade or a halo. The plan tube, the running-step plate and the session orb are the only objects that carry light, because each shows a state.

## Shapes

Three corners and a pill: 3px for a keycap or chip, 5px for a control or a row, 8px for a card or a dialog, and a full radius for status pills, the plan tube and the dock. A state never has a pressable key's shape, which is why a status pill is round and a key is not. Borders are one pixel hairlines; a thick coloured edge on a rounded card is not used (the keycap's thicker bottom edge is a key, not an accent border).

### Motion

Motion has three jobs: show a state change (a seal closes, a pill turns), keep place when something opens or closes (a dialog, a popover, a disclosure, a peek, a pane), and answer a press or a save. Anything else does not move, and nothing a person does by keyboard at speed (opening the palette, walking a list, switching its scope) animates at all.

The vocabulary is `--motion-press`, `-quick`, `-move`, `-slow` (90, 140, 220, 320 ms), `--ease-enter` (settles), `--ease-exit` (accelerates away), `--ease-move` (eases both ends), and, for something alive, `--motion-loop` (1.7 s breath) and `--motion-spin` (800 ms sweep). A pane, popover or dialog arrives with opacity and a few pixels of transform, and leaves faster than it came. The one-off signature choreographies of the step seal, the task mark and the run dial keep their own timing and still use the three curves.

**The Visit Transition.** Opening a knowledge page or a waiting proposal from a link in a wrapup is a visit, and it has a direction: the destination arrives 24px from the right on `--motion-move` and `--ease-enter` while the wrapup leaves to the left on `--motion-press` and `--ease-exit`, and Back mirrors it. The wrapup returns at its old scroll position with focus on the link that was opened, ringed for a moment. Every other navigation keeps the shared pane transition, and under Reduced motion the visit lands at once with the same position and focus.

**The Transform And Opacity Rule.** What moves is `transform` and `opacity`. Colour, border colour and shadow may change on hover and press, and a measure bar (the plan tube, a usage gauge) may change its fill, because that is the value. Nothing animates height, margin or position, and nothing overshoots: a curve never leaves 0 to 1 and a stamp lands without a rebound.
**The One Switch Rule.** `data-motion` on the document is `reduced` when the Motion setting says Reduced or the system asks for less motion, and the stylesheet and scripts read nothing else. Under it every transition lands at once and every loop stops, and each state still ends in its new look.

**The Native Scroll Rule.** Scroll panes use native wheel and touch input. Revealing a document heading, a plan step, a page of project tasks or a walkthrough step uses the browser's smooth scroll. Reduced motion makes these reveals immediate. Walkthrough keyboard steps and the first reveal in a source file are immediate so the reader can move directly to the new lines.

## Components

### Buttons
- **Shape:** 5px corners, 32px high (28px small), Fira Sans 13.5px.
- **Primary:** the gold key (flat accent fill with a one-pixel darker edge, ink text, semibold); one per screen.
- **Secondary:** flat Raised Slate key with a hairline edge; **Quiet** and **Ghost** have no fill until hover; **Danger** turns rose and **Danger-quiet** stays ghost until hovered, for a delete repeated down a list.
- **Disabled:** the face drops to the surface tone with a hairline and the label to Subtle (5.9:1), never an opacity, so a gold key that is off is no longer the loudest thing on the screen and its reason stays readable. A busy key keeps its face.
- **Hover / Focus:** colour changes at 140ms; a 2px amber outline with a 2px offset on keyboard focus (`focus-ring`), or inset inside full-bleed rows of overflow-clipped cards (`focus-ring-inset`).

### Status Pill
A 22px full-radius pill with one word, the state of a record: neutral, progress (soft gold), review (solid gold), done (green), filed (verdigris), running (indigo with a pulsing orb) or danger. A task's pill is its stored status alone; what sessions do on it is plain text with a glyph beside it (the indigo orb, the amber check), never a pill.

### Anchor Chip
Fira Code in cyan on the surface well with a hairline, 3px corners. A copy button beside it copies `/rk` followed by the anchor; the current anchor is the bright one.

### Sub-navigation
Tabs under a title at body size (13.5px), with a count each in Fira Sans tabular figures, a gold rule that scales in under the current one, and an amber round pill for a count that waits on the reader. It is the same component for the task page, Library and the project page, as links.

### Menu
The dropdown under the menu key is 308px with one row per page: Review, Projects, Time, Library, Security, and Settings under a hairline. A row is at least 48px: a 16px icon, the page's name, one Caption line saying what the page holds, and its count. The page on display is raised, its icon gold. What a page holds is picked inside the page, never in the menu. Projects covers the catalog tree, which opens projects, companies and connections.

### Tree
Rows of 32px (30px for what sits under another), 5px corners, a raised slate fill on the address in view. A branch folds from its chevron and opens from the rest of its row. A review count is soft gold, a session at work an indigo dot, a missing credential a yellow dot.

### Principle Map

A grid with topics as rows and sources as columns: a language, its frameworks, then in a project its own.
The topic column stays put while the columns scroll, and a hairline bracket runs from a language over its
frameworks. A filled square holds principle titles as raised chips; an empty one is a dashed slot that turns
amber only under the pointer or focus, or reads "Says nothing" where the map only reports. "wins on this
topic" is a quiet outlined pill, never a colour. Below 39rem the columns unstack under each topic.

### Figure Strip
A pane's numbers side by side in one hairline card, the label in Caption over a Display figure; only the review count (soft gold) and the work in progress (indigo) are coloured, and zero counts stay untinted.

### Projects Table
**All projects** groups rows into collapsible company bands by default (**By company**), with a **Flat** toggle beside the status filter for cross-company comparison; single-company panes keep the ungrouped table without band headers or row delete keys. Each company band header sits on Raised Slate anchored by a 2px left rail and bottom hairline from `identityHue`, showing the company mark, link, project count, a pulsing Session Indigo live-session pill and a soft-amber review roll-up. Project rows sit on Slate Surface with an inset focus ring, a copyable cyan anchor chip (in grouped and single-company views, or company mark + name with a narrow-width caption in Flat view), a soft-amber review pill, a pulsing indigo session orb, a recessed canvas-well task composition bar using Filed Verdigris for done tasks, and Filed Verdigris titles for archived projects that stay above the Subtle Floor. Band disclosure, sort/filter reorders and view switches run on `--motion-*` tokens and drop spatial movement and loops under Reduced motion while keeping every state visible.

### Project Sections Ledger
On a project's summary pane, a hairline card of one 52px row per page of the project, in the order and under the names of the project sub-navigation: a 18px stroke glyph, the page's name at Body weight 500, one Caption line saying what it holds today, and its count in Fira Code. A count that waits on the reader is a soft-gold pill (*N waiting*) and a missing credential a yellow dot; nothing else is coloured. The whole row is one link with an inset focus ring, and a chevron slides in on hover or focus and shows at once under Reduced motion. It sits left of the work that waits (Waiting for you, In progress) and stacks above it under 940px.

### System Bar and Connections
A connection belongs to one of six systems, and a screen shows one system at a time. The **system bar** is the first row of the card on **Connections** and on a project's Connections page: six equal 60px cells on the canvas tone in the fixed kind order, each a 20px logo, the name at Body weight 600 and a Caption line saying how much there is (*3 instances*, *11 paths*, *Not used*, *None yet*). The open cell takes the Slate Surface of the body under it and loses its bottom hairline, and only its logo wears the brand colour; no amber marks it. What waits on a person follows the count: a yellow dot (*2 waiting*, the reasons in its title) or a rose triangle (*1 failed*). Arrow keys walk the cells and Enter opens one. Under 1040px of its own width a cell with a mark drops its count; under 780px the logo stacks over the name.

On **Connections** the body is a 272px list, with the company filter over it, beside the open connection. A row is 52px: the name, then what the connection covers in Fira Code or, in its state colour, what is missing, with the marks of its companies or a yellow **Not shared** at the end. The open connection is a ledger of hairline rows (a 148px term, the value, its keys) for the address, credential and last check, then **Used by N projects**: the companies, their projects named once, the name sessions use in cyan and the target with its shared path at Subtle and its leaf bright. A system with none shows its logo, one sentence and a ledger of what to have at hand. The amber key names the open system (**+ New GitLab instance**) and turns slate while the open connection has no credential, because **Add token** is then the amber one. Under 820px the list goes above the connection.

A project's page keeps one header row for its columns, and each connection is a section over its bindings, edited in place. A company's **Shared connections** names each system once in a 148px gutter, groups parted by a strong hairline. A stored credential reads at the Subtle tone everywhere.

### Fields
Flat: a 1px Field Edge border over the canvas tone. Focus swaps the edge for amber and adds a one-pixel ring of it, two pixels in all and no halo; every field focuses in amber, the cyan label field included. Invalid turns the edge rose. Disabled drops to the surface tone and Subtle text.

### Pause Ruler
How long Talk waits before it sends, drawn as a distance. Nine indigo bars stand for the voice, and a hairline runs from them with the pauses at their true scale: 5rem to the second, so 5 s is five times as far as 1 s. The chosen pause is a slate key with the Return arrow, standing where the message would leave, and the line up to it is thicker. The other pauses are ticks with their amount in Caption.

At rest nothing is gold. Picking a pause plays it once at its real length: a gold line runs from the voice to the key, and the key is pressed and lights in gold when the line arrives. Picking another one starts over, and opening the page plays nothing. Under Reduced motion the key is simply at its new place. The pauses are radio buttons, so the arrow keys move between them. In a panel narrower than 44rem the ruler goes under its label, and it shrinks with the panel. Disabled, the bars and the key lose their colour.

### Toast messages

Notifications stack bottom-right above the Dock on opaque Raised Slate cards with a 1px hairline and Lift shadow. A 22px circular drawn badge carries the status (safe check or danger alert), action controls sit as soft-amber keycaps beside the dismiss key, and a 2px transform-only progress rail counts down and pauses on hover or keyboard focus. Errors use `role="alert"` and confirmations `role="status"`.

### Dialog Close Key
A 28px ghost key with the drawn cross, the last item of the header of every dialog, sheet and panel that is not an alert, named Close and disabled while the dialog must finish first. An alert dialog (confirm, leave, send back) has no cross: its choices are its buttons.

### Project Export

The export dialog is centered in the window. Its title, format selector, selection count and actions frame a single scrolling checklist. The primary key names the selected format. Component names and their folder paths share one row, with the name taking priority and the full values available on hover.

### Header Capsule
A 36px surface capsule with a hairline, grouping segments or keys. The status capsule holds the account usage, the run queue and the review count, parted by hairlines; review is the only amber segment. A screen with no status draws no status capsule.

Each account usage meter is a 40px segment with a provider mark inside a 32px dial and the percentage in the opening at the bottom. Normal readings use neutral ink, and warnings and critical readings use their status colours. A dashed track and a dash show an unavailable reading. Reset times and individual windows appear when the meter is hovered or focused. Below `70rem` of header width the segment tightens to 34px; below `54rem` on Windows or `48rem` everywhere secondary dials collapse into a `+N` chip whose popover keeps their readings and actions reachable. Queue, review and knowledge controls keep single-line labels, fold to icon-only below `70rem` (keeping the review count), and retain their full counts in accessible labels and tooltips.

### Provider Keycap
The session provider selector is a 36px square beside the status capsule: an icon-only key with an 18px mark, 8px corners and a 3px bottom edge. Its fill and edge are tinted with the colour of the provider it holds (Claude coral, Codex the text tone, Antigravity blue), brighter on hover. An unavailable provider turns the edge yellow. On selection, the new mark settles into the key as its tint changes. Reduced motion applies both immediately.

### Run queue

The launch dialog sets provider, model and effort for one entry. Use a labelled radio group and the provider marks, with the plan's next provider visible beside the choice. Keep catalog status close to the fields and make confirmation the single amber key. Stack the providers and fields below 26rem of dialog content. The queue puts Order above Settings below 44rem of panel width. Below 25rem of row content, the row actions move beneath the title, saved launch and live provider. Titles and quota messages wrap at every scale. Use the shared dialog transition and focus restoration.

### Header Microphone

The microphone expands to say what dictation is doing and where the words go, `into` a name. With a focused field the name is the field's and the header previews the words still being recognised. When dictation writes to a destination of its own, such as Talk, the header shows that name and no preview, because the destination draws the words itself. The three bars are one component, shared with the Talk panel. While the microphone rests they stand still at 35% opacity and the clock goes on: dictation is on, and nothing is being heard.

### Plan Tube and Step Seal
The plan tube is a glossy gold fill in a sunk trough, green when complete, with a sheen while a session works. The step seal is a ring that stays open on a claimed step and closes on hover, ripples and pops once on acceptance, and shows a comet and ticks while running. Only a person marks a step done.

The Plan footer puts the latest acceptance on the left and the current step’s decision controls on the right. A green check identifies the confirmation. Reopen is a quiet action. Long titles truncate, and the decision controls wrap together onto a second line when the pane runs out of room. The footer stays in the layout when the last acceptance returns the reader to the overview or canvas.

### Task thread and composer

The timeline and composer share a centered lane up to 62rem wide. The timestamps share its right edge, and prose caps at 68ch. Below 60rem of pane width, the Plan rail becomes the Plan strip at the current text scale. Expanded commands pair the outcome with a trimmed description or “Shell command.” The message field, Stop and Send are 2rem high for a single line. The field grows up to eight lines, then scrolls. The actions stay on its bottom edge and wrap together when space runs out.

### Dock

Running work, command updates and live sessions share one pill bar, 36px high with a full radius, in a row below the page and its entire footer. Each piece is a segment of the bar parted by hairlines, and every segment has the bar's height: size never says which piece ranks first. An empty row takes no space. One dock panel opens above the row at a time. A terminal selected from the sessions panel floats above the row. Escape and outside presses go to that terminal while it is open.

A panel is 420px wide and its list at most 480px high, or two thirds of a short window. Both panels draw the same entry, parted by hairlines: a paired mark (the company logo at 36px with the project icon at 22px on its bottom-right corner), a `Company / Project` line, the title on up to two lines, then the anchor. A session entry follows with its provider, a `chat` or `approve` tag, `live` or `skip perms`, the keys to log the latest commit and to stop, and its connection chips; a running entry sets elapsed time and stop beside the anchor. A session entry also carries its provider's mark as a watermark: half again as tall as the entry, cut by its right edge, under the text, at 9% for Claude and 6% for Codex and brighter while the entry is hovered. Pressing anywhere else on an entry jumps to the work. A session segment reads, left to right, the provider's mark with its state dot, the task code, a short state word (`Working`, `Approve`, `Review`, `Stuck`, `Idle`, `Ended`), the plan tube and the step count `3/5`. Order is the rank: the bar shows as many session segments as its measured width allows, following the text scale, in the order of what needs you most, and folds the least urgent into `+N`. When the order changes the segments slide to their new places and keep their size; under Reduced motion they land at once. Only the first session draws an action, `Approve` or `Review`, as a 24px amber pill in place of its state word, so there is at most one amber key on screen; a second session in review shows the word as plain text. Pressing any segment opens a peek of its own thread, whose head carries the task title and the newest line; `+N` and the peek's All sessions footer open the list, and so does a project session with no task. The Review key of a claimed step opens that step on its task's Plan tab. Under the head, one row of actions: Full thread, Open task, Open terminal (a live terminal session only) and Close session, parted from the others and in the danger tone. A finished plan session whose task has open steps adds a band with Start steps, which runs the whole task in that session; it is the gold key unless a segment holds the amber one, then slate. Below 56rem the tubes leave and the count stays.

While the server replaces a stale `/rk` command at startup, a status segment at the bar's left end reads `rk commands updating` beside the running step seal. It is not a button and leaves when the update ends. The Claude Code section of Settings shows the same seal and words in place of its status badge and Repair, and the Settings key shows no warning triangle meanwhile.

### Talk Panel

The open talk is a sheet at the bottom right, above the dock and under dialogs: 26rem wide, 22rem when the window is narrower than about 56rem, and at most 37rem high. It never dims the page, holds the focus or locks the scroll. From the top it carries its subject, the conversation, the draft on the canvas tone, and a foot with the screen the next words are filed under, the field and the keys. The draft joins the screens walked through with one vertical hairline. Words still being recognised are Subtle with a dotted underline.

The subject is a task, by its title, or a project's pages, as `Knowledge base` with the project's icon and name beside it. A knowledge page is named by its own title with the book mark, never with the project and tab before it.

The knowledge talk starts at the foot of the page list, the group of keys that act on the whole knowledge base: `Talk about all pages` across the full width, Scan tasks and Restructure as a pair below it, then the coverage line with its bar. The talk key is slate at rest and in the session tone while its talk is open or folded. When it is off, the reason is a caption under it, not only a tooltip. The icons of the pair leave when the foot is narrower than 14rem. The count beside Changes settles in at the move tempo when it grows, never when the tab opens.

Folded, it is a 36px pill at the right end of the dock's row. A 14px slot at its left shows the one thing going on: the bars while it listens, a gold ring that fills during the pause, the live dot while the session works, the speaker while it reads. News is marked in indigo: `1 answer`, `Asks approval` or `Not sent`. The dock leaves its session out meanwhile.

The panel takes the amber while it asks for something: Send with a draft, Allow on an approval, Start again after the session ended. The page's own gold keys turn slate for that time, and Discuss on a knowledge page stays slate as long as its project's talk is open. While pointing, the amber is the outline around what a click would pick, with its name on a tag, and Send is slate too. The panel then rises over the outline, so a large pick never tints it.

When a message leaves by itself after a pause, the right end of the `Now on` line says what comes next: `Sends 2 s after you stop`, which opens the setting; `About to send` beside the key Wait; `Waiting for you`; or `Answer the request first`. Send is slate while the person speaks, because nothing is asked of them. Half a second into the pause it starts to fill with gold from the left, and it is full when the message leaves. It is gold and still only when the message waits for the person: after Wait, an edit, typing or a send that failed. The gold face is in the page only while it fills, or it would keep the page's own gold keys slate for good. Under Reduced motion Send is gold at once and the line says `Sends in 2 s`. The line keeps its height and the keys keep their width from one state to the next.

While an answer is read aloud, the sentence being read stands on the session tone at 34% in the primary text colour. Nothing else about it changes, so no line moves. The conversation keeps that sentence in view instead of following its end, until the person scrolls. The `Now on` line says `Reading aloud` in the session tone, beside a speaker whose two waves rise and fall one after the other. The microphone key reads `Paused` in muted text with a thin session outline. `Cut in` takes the place of Send in slate. It is the same key, so its width and the focus stay. A speaker key stands before Fold and Close: with its waves when answers are read, with a cross when they are not, absent on a Mac that cannot speak. Under Reduced motion the speaker stands still, fully drawn. When the voice stops by itself, one line over the field says `Not read aloud.` and why.

The sheet arrives from its corner and leaves faster, a sent message rises out of the draft, and the outline slides between elements at the quick tempo but follows a scroll at once. Opening, folding and closing by keyboard do not move.

## Do's and Don'ts

### Do:
- **Do** keep exactly one amber thing asking for action on a screen, and let the review count be the only amber segment of the header.
- **Do** show an anchor as a cyan Fira Code chip with a copy key, wherever a task, project or note is named.
- **Do** show a project's company beside its name wherever the name could be ambiguous.
- **Do** read sizes, radii, durations and colours from the tokens in `main.css`; the 11px floor and the three corners are the whole scale.
- **Do** make a state change visible without motion: the seal, the pill and the tube must still end in their new state under Reduced motion.

### Don't:
- **Don't** introduce a palette, a typeface or a new token family; a redesign changes structure and hierarchy, never the world.
- **Don't** use amber, cyan or the status colours for decoration, series colours or selection that is not "here".
- **Don't** add a light theme or a mobile layout; both are out of scope.
- **Don't** put a bracketed font size, a bracketed radius, a numeric `duration-*`, a literal `cubic-bezier`, `transition-all` or a `prefers-reduced-motion` query in a component; the tokens spec fails on them.
- **Don't** let Claude's work read as accepted: only the console marks a step done, and the UI must make the claimed state legible as waiting.
