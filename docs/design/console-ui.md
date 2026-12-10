# Console design

## The report

The weekly and monthly report is a regrouping of the sessions the timer writes, and it is built
in the browser rather than behind an endpoint of its own. Everything it needs is already in the
window: the sessions, the tasks and the companies are loaded whole at startup, so a report is a
question about data that has already arrived rather than a new one to ask the server. The
grouping is a pure function over them, `common/report/time-report.ts`, which is what makes the
arithmetic testable without a database.

A session counts on the local day it started on, which is the rule the calendar already uses, and
one still open counts up to now. Both are the readings a person checking a total against their
own memory of the week would make.

The company filter holds ids, and an empty selection means every company rather than none. The
chips are built from the unfiltered period, so narrowing to one client never removes the way back
to the others.

## Provider tokens

`ProviderReportPage` is the Time screen looking at providers: it reads the console catalog and
token usage stores through `useProviderReport`. `buildProviderReport`
uses the tallies for all-time and per-task token totals, the daily entries for UTC periods, and
the acceptance dates in the catalog for closures. A closed task uses its latest non-draft step
acceptance date, or its own acceptance date when there is no step date. The task's tallies give
its credit. A step's own tallies give its credit. Closures that have no date sit below the dated
periods and contribute to the all-time figures.

Its tree is `TimeSwitch` and a Week, Month or Year key over all time and the periods
(`ProviderPeriodList`), each with its tokens; the grouping and the period live in the address
(`lib/provider-selection.ts`), and a new grouping keeps all time or moves to its latest period.
The pane has three figures and a table by provider with the full token breakdown
(`ProviderReportByProvider`). All time adds every period side by side
(`ProviderReportPeriods`, scrollable horizontally and with an empty state when no periods exist); a period adds the tasks that consumed tokens or closed in it
(`ProviderReportTasks`, showing each task's company beside its project). Opening a task from that list goes to its description.

## Structure

The console has no permanent task list and no fixed columns. A person moves between pages listed
in one menu, all inside one shell: the header, the page, and the sessions dock at the bottom left.
What the person keeps open is the one standing exception: the working-set bar under the header,
described in its own section below.

```mermaid
flowchart LR
  Menu[Header menu] --> Review
  Menu --> Projects
  Menu --> Time
  Menu --> Library
  Menu --> Security
  Menu --> Settings
  Review -->|task link| Task[Task page]
  Review -->|Review N changes| Changes[Waiting knowledge changes]
  Changes -->|Accept, Reject| Projects
  Projects -->|project page, Tasks tab: row or ⌘K| Task
  Task -->|Accept, Send back| Review
```

The mockup in `.impeccable/mocks/redesign/app/index.html` is the source of truth for layout,
hierarchy and the copy of labels. Open it in a browser: it is a static site with hash routes and
in-memory demo data. Its simulated session, which claims a step after a few seconds, is replaced
in the build by the terminal, session, run queue and usage stores. A number the mockup invents
(the filed total, lane totals, adherence counts) comes from the real source or is left out.

### Page frame

Every screen is a page header, optional tabs and a body, and the body is always as wide as the window: no screen is held to a centred column. A body is a ledger (a table whose title column takes what the others leave), a workbench (an index beside the main area, with an optional inspector), a grid of cards that adds columns as the window grows, or a form grid (`form-grid`: `FormPanel` cards side by side, each setting a `FormRow` with its name and hint on the left and its control on the right). Only prose is centred, and only inside a document pane that itself fills: the page-width menu (Narrow, Standard, Wide or Full, one choice for every document) sets the width of the text, and the editor's read view takes it from there. Form fields are never stretched across a wide window. Projects, Companies, Connections, Time and Settings have no page header or tabs: they are a tree beside a pane ([the tree screens](#the-other-sections)), and the Settings pane stops at 1040px.

### Narrow windows, text scale and page width

The console is used down to an 800px window at every text scale (90% to 125%) with no horizontal page scroll. A threshold is written in `rem`, so it moves with the text scale: a column that folds at 60rem folds at 960px, and at 1200px when the text is 125%. A component asks its own width, not the window's (`useNarrowerThan`, which compares an element with a number of rem at the current scale), so the dock or a terminal float taking width folds it too. Below its threshold each piece gives up one thing and keeps the rest:

| Piece | Below | What it does |
|---|---|---|
| Header (`app-header-grid`) | 56rem | The menu key keeps a column of its own (7rem; 11rem under the macOS traffic lights), the search shrinks to 8rem, the status capsule keeps 20rem. |
| Header of a page with its own title and actions (Security, Library) | 72rem | The actions keep 22rem, so they are never cut or drawn under the window buttons. |
| Header with the Windows window buttons | 48rem | The usage dials after the first are left out; the Provider tokens page has all of them. |
| Task page (`TaskPage`, `TaskRail`) | 60rem | The properties bar stays an icon bar and opens over the tab on request; it closes on Escape or a press outside, and the remembered choice is untouched. |
| Plan tab (`TaskPlanTab`) | 52rem | The steps and the open step take the tab in turn: the overview is left out, opening a step hides the list, and Back to the overview returns to it. |
| Project task ledger (`task-columns.ts`) | 980px / 900px of the list's own width | Updated, then Plan, leave the columns; the optional columns already leave earlier. Work keeps its words only on a list that folded nothing and leaves it 200px, and keeps its glyphs and counts otherwise, each named for a screen reader and in a tooltip. |
| Note header (`NotePane`) | 16rem of title | The kind and Delete controls wrap under the title. |
| Walkthrough workbench (`WalkthroughWorkbench`) | 62.5rem / 50rem | Under 62.5rem the article column fixes at 340px; under 50rem the article, diagram and live source panes stack vertically. |
| Review · Knowledge (`KnowledgeReviewPane`) | 48rem | Preview rows tighten their verb column to 8rem and drop the left icon inset to align with the card padding. |

Density (comfortable or compact) and page width (Narrow to Full) change only the height of a ledger row and the width of a reading column: they never fold anything, and a narrow window wins over a wide page width.

### Motion

One vocabulary, defined in `DESIGN.md` (Motion). The shared transitions in `main.css` are the whole set a component uses by name:

| Name | Where | What moves |
|---|---|---|
| `route-pane` | A tab or pane replacing another (task tabs, settings sections, project panes, peek) | Opacity from 0.8 |
| `route-pane-in` | Task tabs, the Plan inspector, note bodies and Security views | The incoming pane animates from 0.8 opacity. The outgoing pane leaves immediately. |
| `disclosure` | A row, group or panel opening in place (tree, ledger row, commit rail, advisory card) | Opacity and 4px of transform |
| `dialog`, `slide-over` | Dialogs, confirms, side sheets | Opacity and 6px of transform; a sheet slides from its edge |
| `popover` | Menus, the dock, the usage meter | Opacity and a few pixels from the key |
| `fade-quick` | A field, notice or hint appearing | Opacity |
| `date-step-*`, `review-claim-*`, `step-list`, `project-list`, `company-band` | Stepping a month, a claim leaving Review, a step reordering, a table regrouping | Opacity and transform; the next claim takes the row's place |

The command palette does not animate when it opens, closes or changes scope. Under Reduced motion every one lands at once.

**One switch.** `usePreferenceEffects` writes `data-motion` on the document: `reduced` when the Motion setting is Reduced or `prefers-reduced-motion` is on (it follows a change of the system setting), `full` otherwise. The stylesheet has one block under `:root[data-motion='reduced']` that cuts every transition and animation to an instant and stops the loops, and components add to it only to restore a resting state. Scripts ask `motionIsReduced()` (`common/config/motion.ts`) for scroll behaviour and the camera of the flow and diagram canvases. No component carries a `prefers-reduced-motion` query or a `motion-reduce:` variant, and `design-tokens.spec.ts` fails on one, on a literal `cubic-bezier` and on `transition-all`.

### Screen map

| Mockup route | Real route | Screen |
|---|---|---|
| none | `/`, `/work`, `/work/board` | Redirect to the project list, so an old link does not 404 |
| `#/task/:id/:tab` | `/task/:id/:tab` | Task page, tab `description`, `decisions`, `plan`, `wrapup`, `notes`, `time` or `deviations` |
| `.impeccable/mocks/review-split/index.html` | `/review/:key?`, `/review/knowledge` | Review: Claims and Knowledge tabs |
| `#/projects`, `#/projects/:id/:tab` | `/projects`, `/projects/:id/:tab` | All projects, project page (`/projects/:id/diagrams?diagram=<id>` opens a project diagram or walkthrough full-screen) |
| `.impeccable/mocks/company-tree/index.html` | `/summary/:id` | Project summary beside the tree |
| `.impeccable/mocks/knowledge/index.html` | `/projects/:id/knowledge/:view?/:record?/:sub?`, `/projects/:id/blueprint/history` | Knowledge tab, waiting changes and version history; `/projects/:id/pages` and `/components` redirect to it |
| `#/companies` | `/companies/:id?` | Company |
| `#/connections/:id` | `/connections/:id?` | Connections |
| `#/time/report` | `/report` | Time, as the report or one day |
| `.impeccable/mocks/section-menu/index.html` | `/provider-report` | Time, as the provider tokens |
| `#/time/calendar` | `/calendar` | Time, as the calendar |
| `#/library/diagrams` | `/diagrams` | Cross-project diagram gallery, walkthrough workbench and canvas viewer |
| `#/library/claude` | `/claude` | Claude files |
| `#/security` | `/security` | Security |
| `#/settings/:section/:topic` | `/settings/:section?/:topic?` | Settings |

The routes that exist today keep their paths: the redesign changes what a screen shows, not where it
lives. `/` is no screen of its own: it goes to the project list, and `/review` and `/settings`
are new. A ledger row's title, a card and the sheet open the task page at `/task/:id/description`; a note in view
is part of the path (`/task/:id/notes/:noteId`). `/console` hosts one full-size session, a terminal or a chat, and nothing else: the session key
on a task's tab and a deep link show either there, and every way of opening a [chat](#the-full-size-chat) shows
it there (the sessions list and **Watch session** float a terminal above the dock instead); a visit with
neither goes on to the task page of the task in view, or to the project list. The notes list, the steps, wrapup, description and deviation panes of the old
console are gone; their tabs are on the task page.

### The header menu

Back and Forward precede the menu and project switcher, as one rocker with the trail key between them. The provider selector sits after centered search, before status.

The trail key (`HistoryArrows`, `HistoryTrail`; mockup `.impeccable/mocks/history-trail/index.html`, direction B)
opens the window's history as one trail: earlier places above, the current one tinted amber and marked *here*,
places ahead below, each with its kind, where it belongs and how many places away it is. A place's kind is
a glyph on a tile and a tone on the word of its title that names it (`HistoryPlaceGlyph`, `HistoryPlaceTitle`;
mockup `.impeccable/mocks/history-kinds/index.html`, direction B): task in cerulean (Description, Changes, Wrapup,
Time), Plan in teal, Decisions in magenta, Deviations in tangerine, Notes in parchment, Knowledge (a page, a
component, the blueprint) in violet, Diagrams (a project's tab or the library) in moss. Project pages, screens and
sessions (Terminal, Chat) stay grey: they are where the reader was, not a record. A pick is one move
(`goTo`), and the places after it stay as Forward. ⌘⌥↓ (Alt+↓) opens it from anywhere, next to the arrows'
⌘⌥← ⌘⌥→, unless a modal is open. Focus opens on the place one back, so ↵ at once equals Back; ↑ goes further
back, ↓ comes forward, Esc closes and returns focus to the key. The current place takes no ↵. A place deleted
since stays on the spine where it sits, dimmed and tagged *deleted*, its glyph kept on a dashed grey tile, and
cannot be picked. The trail shows the
8 nearest places on each side and cuts the rest into one line (`+ 4 older places · Back reaches them`).

The menu key in the header is three lines, the name of the page on display (hidden when the cell is
under 24rem), the risk count (critical advisories, in the alarm tone and led by the shield, shown only when above zero)
and a chevron (`AppNavMenu`, `nav-menu-label`); it opens one row per page, each with a line saying what the page holds
(`NAV_PAGES`): Review, Projects (projects, companies, connections), Time (hours, calendar, provider
tokens), Library (diagrams, exports, Claude files), Security and, under a hairline, Settings. A page owns
the routes of all its views, so the key reads Projects on a company and Time on the provider tokens.
Projects opens All projects. Each count rides on its own row. What waits on the reader is the
amber review segment of the status capsule and appears once; the key's accessible label names the page
on display, sums every alert and lists each in words. A view with no row of its own is picked inside its page,
and ⌘K finds it by name under **Go to** (`viewsOf`). ⌘K opens the search:
a row of group tabs (All, Projects, Tasks, Notes, Knowledge, Go to, In the text), each with how many it found, over the
results. Nothing typed on All opens on **Your projects** (pinned, then recent) and **Waiting on you** (tasks
with claims to review); a query shows a few rows per group with **Show all N**, and a tab shows its group in
full, so an empty query on Projects browses every project. Rows say where a result is: a task and a note carry
their project, every row its anchor in cyan, a task its review count or status, and a text hit the words around the
match with the term marked. For a phrase of three letters or more, the server's hits fill two groups: Knowledge,
with pages and Where to find it entries, each led by its kind and showing its project and anchor, and In the text
(headed **In the text of tasks**), with descriptions, steps, wrapups and notes. **Tab** and **Shift+Tab** walk the
tabs. It opens on every screen, from ⌘K or a click on the `/rk` field (`CommandPalette`, mounted once by
`Bootstrap`); a task opens its page, a note its Notes tab, a step hit its Plan with the step open, and a knowledge
hit its page (`/projects/:id/knowledge/page/:pageId`, with `?entry=` for an entry, which the margin marks and scrolls
to). It is how a person changes task, since there is no list to click. A task row names its
company and project (`Initech Labs / Auth Service`), and so does the owner of a note or text hit, so two
projects with the same name in two companies tell apart. With no page-specific location the `/rk` field
reads "Jump to a task, project, note or screen" and never an example anchor.

The header sheds by the room its left cell has (container queries on `HeaderNavigation`): under 17rem
the project switch goes, under 13rem the arrows fold into the trail key, whose trail then carries ‹ and › in
its head, and the trail key and the menu key stay at any width, so every page and every visited place is one
move away. The header sits on the overlay layer, so what opens from it covers a task rail laid over the page. The review count in the capsule is never reduced to an icon. The run queue key
names itself ("Queue") once the right cell passes 43rem.

## The working-set bar

A bar under the header (two rows while more than one project has open tasks, one row otherwise), mounted once in `Bootstrap.vue`, for moving between the tasks a
person keeps open, across projects, and between a project's task list and its tasks
(`features/workingset`, `WorkingSetBar`). It shows on a task page, on a project page (except while a diagram is open full-screen on `/projects/:id/diagrams?diagram=<id>`) and on a
full-size session while at least one task is open, and nowhere else (Settings, Time,
Companies and the rest leave it and the set alone). A full-size session is `/console` with a task's
terminal in the pane (`useTerminalPaneShown`) or a chat in it (`useChatPaneShown`): the bar marks
that task and its project, the session fills the area under it, and a task that is not open has no
tab marked and is not added. A chat on no task marks its project and no task tab, and not "All tasks".

- **Level 1, `WorkingSetProjectTabs`:** shown only while more than one project has an open task. One
  tab per project, grouped under its company's name, each with the project mark, the count of its open
  tasks and, in soft gold, the count of items waiting for review. The current project's tab has the gold rule.
- **Level 2, `WorkingSetTaskTabs`, for the project in view:** "All tasks N" first, which is the
  project's task list, then a tab per open task: the session key while the task has a live
  session, a dot in the task's own status colour, the activity mark, its code, a truncated title,
  a Plan key and a cross, always shown. Tabs shrink to a floor of 10rem before the row scrolls. The
  keys hint (`[ ]` step, `` ` `` back) ends this row from 1100px. A plus goes to the task list, where another task is opened.
  The activity mark (`TaskActivityMark`) is three bars, never a dot, so it is not read as a second
  status: moving bars in bright indigo while a step is running or the task's chat turn is working;
  still bars in indigo once a step was claimed or done, or a session is open on the task; short
  grey bars when nothing happened. Under reduced motion the working bars sit at three heights.
  Only the [followed chat](#the-full-size-chat) reports a turn, so a task whose session is elsewhere shows
  working from a running step alone. The keys and marks stay at full size while the task title
  truncates. A tab has up to 28px extra for a session key and 24px extra for a Plan key.
- **The Plan key** is a link beside the task tab, styled like the session key. Its checklist glyph
  sits beside the executed-step count (`3/7`), which includes claimed and done steps and excludes
  drafts. It appears when the task has at least one step outside draft, and goes straight to that
  task's Plan. Its label and tooltip give the full count and say how many wait for review. The
  key lights up on that task's Plan, and a soft-gold face takes precedence while review is due.
- **The session key** (mockups `.impeccable/mocks/terminal-tab/index.html` and
  `.impeccable/mocks/chat-tab/index.html`) is a button of its own beside the tab, a terminal glyph or
  a speech bubble after the kind of the task's live session; a task has one live session at most, so a
  tab never carries both. It is named "Open the terminal of RK-12" or "Open the chat of RK-12": one
  press shows that session in the full pane, without selecting or closing the tab. It is lit and
  pressed while that view of that task is on screen, where a second press does nothing; the tab itself
  goes to the task page. It follows the session list the console holds: a session that ends out of
  sight keeps its key until the list is next read, and pressing it shows the empty view with
  **Run here**. A chat that ends on screen keeps its lit key until then too.
- **The set belongs to the person.** A task joins it when its page is opened and leaves it only
  through its cross. A running session, a queued run or a waiting review never adds, removes or
  orders anything. It is saved on the server (`working_set_task`, `working_set_place`,
  `/api/working-set`), so it survives a reload and a second browser; a second window sees a change
  on its next reload.
- **Where a project lands.** Pressing a project tab goes to the place last seen there, or to its
  task list when that task is no longer open. Closing the task in view goes to its neighbour in the
  same project (the one opened after it, else the one before it), else to the task list; the server
  decides that so every client lands the same way.
- **Keys**, bare like the console's others, off in a dialog, in a field, while `?diagram=` is open (so `[` and `]` step chapters or sheets) and with Cmd, Ctrl or Alt
  held: `1` to `9` open the n-th project of the bar, `[` and `]` step through the open tasks across
  projects and wrap, and the backtick flips to the previous place. The previous place is kept in
  memory and is not saved.

Variants the mockup (`.impeccable/mocks/task-switching/index.html`) also drew, a keyboard switcher
and a bottom taskbar, are not built.

## A project's tasks

A project's Tasks page is one table, the ledger, of the project's tasks. The mockup
`.impeccable/mocks/task-list/index.html` draws it. Task, Title, Status, Plan and Updated are always
there, with a column of row actions; the rest appear as the list widens (`lib/task-columns.ts`):
Tokens from 1100px of list, Tag from 1220px, Step or summary from 1420px, Notes and Time from
1620px, Issue and PR from 1820px. A column no task of the project fills is left out, and the
**View** menu takes any of these six away, saying why a ticked one is not on screen. **Step or
summary** is one line (`lib/task-step-line.ts`): the running step, else the first claimed one, else
the next open step (the one a flow stands on), else the first line of prose of the description.
Every data column but Step or summary and Issue and PR orders the list from its head, and a second
press turns the order round; ties stay newest first. The anchor chip is not on every row.

An epic is a row of its own, drawn with the stacked-plates mark in the epic tone and a chevron that
folds the tasks it gathers: they are listed under it, indented on a thin rail, and nowhere else,
and its Plan column says how many there are and how many are done. A task whose epic is not
listed with it (another view, or a filter) keeps its place and carries the epic's name as
a chip. The grouping is `features/project/lib/epic-entries.ts`; which epics are folded is kept in the
project tasks store and not remembered.

The head is the project page's scope bar (below): the project switcher as the title and what to know
about the project. Under it, the composer and the views are one section, `ProjectTasksSection`: the
project in view adds the plan adherence strip, and the ledger shows no project headers.

The composer (`TaskComposer`) is the one way to start work: one line that grows with the text, the
project's folder and a split key. The key starts a quick task with the saved provider. Its menu offers a provider for
this run when both CLIs are installed. **Plan a task…** opens the New task dialog with the text
as its title, as does `T`. With no folder the key is inert and says why, and planning still works.

The views are sub-navigation tabs with counts: **Needs me**, **Running**, **Open**, **Filed** (the
`DONE` tasks) and **All**. At their right end, wrapping under them when the window is narrow, are a
search over title, code and step line, the **Status**, **Tag**, **Epic** and **Type** (Planned,
Quick, Epic) filters, **Clear** while any of them narrows the list, and **View**. A filter takes
any number of values, each shown with how many tasks of the view hold it under the search and the
other filters (`lib/task-filters.ts`). Picking an epic lists it with its tasks. **Status** offers the
five stored statuses, In progress, Blocked, To do, Backlog and Done, and the Status sort runs in the
same order with newest first among equals: what sessions do never moves a task under either. Filters
are kept per project; the status filter is dropped when the view changes, and a tag or epic the
project no longer has stops narrowing it. A status filter saved before it read the stored status is
read back as the stored status it named, and a saved Running or Review value is dropped, so it cannot
hide every row.

The ledger is paged (`lib/task-pagination.ts`, `ProjectTaskPager`): 25, 50 or 100 rows, an epic
always on the page of its listed tasks, so a page can run short. The pager is pinned to the bottom of
the window, says which tasks the page holds out of how many, and offers the first, last and
neighbouring pages. A new view, search, filter, order or page size goes back to the first page;
opening a task and coming back does not.

The rules for views, counts, search and order are pure functions in
`features/project/lib/project-task-rules.ts`, over the rows `features/task/lib/task-rows.ts` builds.
`store/projectTasks.store.ts` lists and pages, `useTaskFilters` narrows and `useTaskLayout` holds how
the list is drawn. The view, the density, the order, the page size, the columns taken away, the side
preview and the filters are kept in `localStorage` by `common/config/project-task-preferences.ts`;
the search text is not.

**Needs me** counts claimed steps plus tasks handed in whole. Narrowed to one project, it counts that
project's tasks, so a count never promises rows the table does not list; the menu badge, the header
review segment and the Review queue count every project, and the tests hold them to each other.

A task's title and leading chevron each open its Description. An epic's chevron folds its members
and its title opens the epic. The status pill is a menu (`TaskStatusMenu`, the same one the
task page's properties bar uses): the pill names the stored status in its tone, the menu, headed
**Task status**, marks it and ends with "Sessions never change it. Their work shows under Work.", and a
change keeps the row listed for a moment like an accept. The **Work** column after it says what
sessions do, as plain text with a glyph and never as a pill (`TaskWork`): **Working step N** or
**Working whole task** with the indigo session orb, and **N to review** or **Task handed in** with an
amber check. Both can show at once, and a task nobody works and nothing waits on leaves it empty.
**Running** and **Needs me** list by these facts, and a task listed there keeps its own status pill. Copy anchor, Edit and Delete stay visible at the end of the row.
Edit opens the existing task dialog for that row. Delete asks for confirmation in the list
(`TaskDeleteButton`). A quick task wears a `Quick` badge beside its title.

A press on the rest of the row opens its **peek** with the task's
`/rk` anchor with copy, up to three claimed steps each with Send back and Accept, a task handed in
whole with Accept task and Send back, Open task, and the session key (`OpenTerminalButton`, which
reads Run here, or Working while a session runs). A person can clear a task's claims without leaving
the list. On a list at least 1500px wide the peek is a pane beside the table (`ProjectTaskPreview`),
under the task's status, title, tag, plan, epic and time: it shows the first task of the page until
another row is pressed, and the columns share the width that is left. Switched off in **View**, or
on a narrower list, the peek opens under its row, one at a time.

Accepting stamps the step's seal in place and keeps the row listed for a moment, so the arrival is
seen before the task leaves a tab it no longer belongs to; every count updates at once. The toast
offers Reopen. Sending back has no Undo: only a session can claim a step again.

## The task page

A task is a page at `/task/:id/:tab`, opened on its Description when no tab is named. The page
is as wide as the window. The page-width choice (Narrow, Standard, Wide or Full, from the key at
the right of the tab strip; Wide at first) sets only how wide the description editor is, centred
in the page; the choice is kept in the browser and holds for every task. The header is two lines: the breadcrumb (company
and project) with the task's actions at its right. **Edit task** leads the actions and opens
the same dialog as the row pencil and the `E` shortcut. The title sits alone beneath.
**Run here** opens work on the task even when a step is selected.
**Add to knowledge** (`AddToKnowledgeKey`) is on the header and on a step's panel: it opens an `ENRICH`
session, the panel's one with the step's checklist number. It is offered on done tasks and steps too; without a project folder it is disabled, the header saying why in a line of muted text under the actions (a standing hint is never amber).
The tab strip is Description, Plan,
Changes, Wrapup, Notes, Time and Deviations, with counts where a count means something (steps,
logged commits, notes, deviations) and an amber one on Plan while a step waits for review; at its
right is the width key. **Run here** uses the provider in the top bar for a new session, or
the live session’s provider (`useRunProvider`). The **Run here** menu (`RunMenuArrow`) names
that provider. Its running group opens the shared queue launch form, and its preparation
group offers Discuss, Plan here, Plan a flow and Replan as the task permits.
The arrow keys walk the menu items only, so they pass over the separator, and a menu with no room
under its key opens above it (`useAnchoredMenu`). A live discussion alone does not turn the key to
Working; a running step does (`sessionAtWork`).
Beside every tab sits the properties bar (`TaskRail`), 272px wide, folding to an icon bar that names each group (Labels, Context, Git) under its icon and that the browser remembers. Plan keeps its own choice and starts folded, so the steps and the step being read
have the width; the other tabs start open. In a column narrower than 60rem the bar stays an icon bar whatever was chosen and opens over the tab (see Narrow windows). Open, it holds on top the **Status** line (the status pill that changes the status), the **Session** and **Review** lines (`TaskWorkLines`: Working on step N and its title, N to review or Task handed in, and None while quiet, so the block keeps its shape when a session starts) and, on a line of its own so it is never cut, the copyable `/rk` anchor,
then Labels (tag, skills, dependencies), Context (what `/rk` hands a session, as a total and a bar of
its heaviest parts, with the tokens the task generated), Window (the context-fill badge of the task,
shown only once a chat turn has recorded one) and Git (the branch and the commits, shown
only while there is one). The Description tab keeps one strip: its views, Fix wording (which also uses the task's steps and decisions, and works with no description when it has any) and Write/Read.

The task and epic tabs fade in beneath the persistent header and rail. In Plan, the inspector
appears beside the checklist and its evidence tray opens locally. Selecting a note keeps the
note list in place while the document body fades in. The console Motion setting and the system
preference both let the new pane appear immediately.

The context-fill badge (`ContextFillBadge`, `rekall-ui/src/features/context-fill/`) is a 24px chip with its own
shape: a thin bar and the percent of the context window a chat session held at the end of its last turn,
neutral below 60 %, warning from 60 and danger from 85, with the tokens over the window and when it was
recorded in its tooltip. It takes one subject, a task or one of its steps, and draws nothing without a
recorded fill. It sits in the Window group of the properties bar for the task and in a step's row, on its
standing line, for the step. The console store's `useContextFills` slice loads a task's list when its rail
opens (`GET /api/context-fill?taskId=`) and replaces it whole when a `context-fill` frame arrives. It is not
`ContextSizeChip`, which measures what `/rk` hands a session, nor `TaskTokenChip`, which counts tokens generated.

With no decision recorded, **Decisions** shows one empty state that holds the two ways to begin, **Refine** (the amber key) and **Add decision**, and the `/rk … refine` command; the band and the find row appear with the first decision. Otherwise it is a band over a find row over the ledger. The band says where the decisions stand and holds
Refine and Add decision. The find row (`DecisionsFindRow`) holds what changes how the list is looked at: the
search with its count, and the switch between **Ledger** and **As the session reads it**; the search is hidden
over the session text and starts empty on another task. `searchDecisions` runs in the browser over the
decisions already loaded, matching the string as typed, ignoring case, and never the key. A match is a 2px amber
underline with no fill (`DecisionFoundText`). What a closed row does not show gets one line under it
(`DecisionFoundLine`): a quote of the first such place when the row shows no match, their names otherwise. An
opened row drops the line, except for the notes of an unanswered decision, which it has no place for.

**Plan** is one row over a workspace. The row (`PlanBar`) spans the tab, never folds and stays
whatever is selected or whichever view is open: the plan tube (shorter below 68rem) with the line that says who has to act (plain text; below 68rem the "N of M done" tally leaves it, the tube and the list say it) (and the drafts still to promote), the adherence figures as one line (accepted first time, sent
back, returned, deviations, and the budgets spent when a flow has spent any; each departure is a key on the flow view, see below), then Hide done (the list view only), **Review next**, the one amber key while a claim waits, and List or Flow (when the steps have routes). The line of figures opens
**Plan adherence** as a panel over the workspace, at full size: its three figures with the help
line, and a flow's visits against each budget. The panel opens from the chevron that ends the
line. It takes no height while it is closed and closes on Escape or a press outside.

Under it, with the list view, the left zone is the step list, a column of 420px that keeps its
width whether or not a step is selected. The steps are grouped by the Claude session they run in
(`PlanSessionList`, `PlanSessionGroup`). A session has a header saying where it stands (accepted,
working now, waiting for you, not started), and a thread through the seals of its steps (`StepThread`)
that breaks where a fresh session starts. The seam between two steps that can still change session shows
**New session from here** under the pointer or the keyboard (`StepSessionGap`), and the header of a
session that has not started offers **Join session above**, which shrinks to an icon in a narrow column.
A session whose steps are all accepted folds to its header while work remains elsewhere, and opens when
one of its steps is selected.

The provider each session runs on sits at the right edge of its header (`SessionProviderControl`): the
provider's mark, its name and a caret, with the name dropped in a column under 400px. On a session that
has not started it opens a menu of the three providers with one checked, a provider whose CLI is
missing dimmed with "CLI is not installed" and a link to **Agent setup in Settings**, and a closing line
that says what the choice launches with: the same provider keeps the session above's model, effort and
permissions, another opens on its own default model and effort with those permissions. Choosing writes
at once and the mark settles into the new provider. Once a step of the session has run, the provider is
a fixed fact: no border or caret, a lock, and a tooltip that says a session keeps its provider after a
step has run. A dashed seam with both marks and an arrow (`SessionProviderSeam`) sits above a session
only where its provider differs from the one above, and **New session from here** names the provider the
new session starts on. A session whose opener stores no provider shows no control.

A row is the step's seal, its number and its title (two lines before it is cut), and under the title
where the step stands (claimed or done and when, working now, open) with one bar for each pass at it:
yellow for a pass sent back, green for the one accepted, indigo for the one a session has in hand.
Nothing lies over the title. The seal is the decision (Accept a claim, Mark done on an open step) and
names it under the pointer; ticking or accepting offers an Undo or Reopen toast. An open step also has a
handle that replaces its number under the pointer, to drag it to another place (or Alt with the arrow
keys), and a **⋯** menu (`PlanStepMenu`): Move up and down with their keys, **Run in** with every
session the step can join (one that has started is greyed and says so) and a new session in front of
its own or at the end, then Return to draft and Delete step…, each with a line saying what it does.
A step that has been started has neither. A step dropped on the edge of another joins the session it
lands in, and a step that opens a session hands the opening to the step behind it when it leaves, so
moving, returning to draft or deleting never merges two sessions (`planStepMove`, `openerHandover`).

While a step, a draft or a session is held, a slot opens in front of every session that has not
started and after the last (`PlanSessionSlot`): dropped there, a step runs alone in a session of its own
(`planStepAlone`) and the sessions after it renumber. The header of a session none of whose steps has
started has a grip that lifts it whole (Alt with the arrow keys moves it one session); every session
then folds to its header, a started one says **Started**, and nothing lands above it (`planSessionMove`,
`sessionIsMovable`). Every move offers an Undo toast that lays the checklist out as it was
(`planRelayout`, `usePlanMoves`); the keyboard's one-place move does not. Under the rows come the
drafts, each a line that selects it: its title, whether a detail is written, its skills, routes (a
count) and a new-session tag, with Promote, which waits for a detail, an arrow beside it that lists
the sessions to promote into, and a handle that drags it onto the plan to be promoted where it lands.
A draft is never written in the list. The line docked at the foot is two lines (the name on the first; the skills key, New session and Add draft on the second), so the name is never cut. It adds a draft (a new step is a draft) and opens it in the pane with the caret in its detail.

With the flow view the graph owns the whole workspace beside the picked step's routes and visits (a column of 340px, where each route is the outcome on one line and its target on the next, so neither is cut). It opens fitted to the canvas; a flow of more than six ranks wraps into columns of
equal height, read down and on to the right, with the routes that cross columns drawn out of the
sides that face each other. Over the canvas, at the top left, the count of moves opens the list of
them (each step the work entered with its move number and the outcome it left by, the open one
last, and Reset moves at its foot); at the top right are Tidy layout (once a step was moved), zoom
out and in with the level between, and Fit. Zooming holds until Fit is pressed. Fit settles the
drawing and its grid together. A press on the canvas or direct camera input interrupts that movement,
and either Reduced motion preference makes Fit immediate. The List and Flow modes fade inside the
stable Plan toolbar. The selected step's inspector reveals beside the graph.

The flow view shows where the plan was not followed, so the loop of a failed pass reads at a glance
(`StepFlowView`, `FlowCanvas`, `FlowNode`, `FlowLoopRegion`, `loop-regions`, `loop-emphasis`). A
**return** is a route that sent the work back to an earlier step it had already entered
(`readFlow().laps`; the forward move after it is not one). Its route is red and three quarters of a
point heavier for each lap after the first, up to four laps, its pill red, and it leaves the left of its step and comes in by the
left of the one above instead of crossing the forward routes between them (`flow-layout`, back
routes only). A dashed red plate with a faint tint holds the two steps and the pill, captioned
**returned ×N**; it is drawn only while the steps stand within 720 by 520px of each other, so a flow
wrapped into columns or a dragged step keeps the red route and loses the plate. A step that was sent
back carries a notch for each pass at it (yellow for a send-back, green for the accepted one,
indigo for the pass a session has in hand), the last five and a count of the earlier ones, and a
step the task records a deviation on carries a small diamond. Both are in the step's accessible
name. On this view each departure on the plan bar (sent back, returned, deviation, budget spent)
is a key: hovered or focused it lights its steps, routes and plates and quiets the rest to between a fifth
and a third of their strength; pressed it holds them lit, and pressing it again lets go. Nothing is lit in the
list view, where the figures are text. The quieting is an opacity change under the motion tokens,
so Reduced motion makes it immediate. No new token or request is involved: laps are read from the
steps' visits, passes from the steps, deviations from the adherence figures already loaded.

The right zone is one frame with two fillings, so nothing moves when a step is chosen. Its header
holds a lead mark, a title, the keys for the previous and next step (the J and K keys do the same,
except while typing) and for hiding the list so the step has the whole tab, and under it one line
of facts. A step's header, body and dock follow the page width (Narrow, Standard, Wide or Full),
centred in the pane; the key for it sits among the header's keys as well as at the right of the tab
strip, and Full gives the detail the whole pane, so hiding the list widens it. The detail has no
second width menu, since the page width is the one setting for it. The overview alone is held to 76rem. A dock at the foot holds the keys
of a decision still to be made. Pinned, the header and dock stay while the body scrolls.

With no step selected, which is how the tab opens, the frame holds the **overview**: its title says
what waits for you ("1 step waits for you"), what runs, or on a plan nothing has been done on yet
how many steps are ready to run ("6 steps ready to run"). Under it a line of notices shows the drafts to
promote and the deviations, when the task has them; then the review queue (Waiting for you,
Working now, Up next, and Accepted, which opens by itself when nothing else is left), each row a
step with what it holds (checks passed, commits, pass and claim time for a claim; for an open step,
the first line of prose of its guide, else of its detail, without headings or a bold label); then the flow to
lay when the task can take one. The dock holds Accept all, a plain key, once only claims are left, and is absent otherwise: Review next lives on the bar only.

With a step selected, the frame holds its **decision**. The title is renamed in place: pressing it
turns it into a field, saved as it is typed. The facts line says the state (a pill), the place, when
it last moved, the pass, and the checks and commits as buttons that open the evidence; a deviation
and, while a session runs or after it claimed, Log commit follow. At its end sit the Write and Read
switch, Reopen on a done step (which asks twice) and Overview (Esc does the same). The body opens
on a **For you** | **For session** switch (`StepAudienceSwitch`) with a caption naming who reads the
open text. For you is the step's guide, written for the developer and never sent to a working
session; a send-back leaves it in place, and while no developer profile is saved a quiet link points
to Settings. For session is the sealed passes hung on one line like a history, then the detail, or
the feedback for the next pass once the step was sent back. A step opens on For you when it has a
guide and is not waiting for feedback, else on For session (`useStepEditor`, which keeps unsaved
edits on both sides and saves only the side typed into). Either text takes the whole width: prose,
tables, diagrams and code blocks all fill the pane. A draft carries the same switch; Promote still
waits for the detail, since it is all a working session receives. Under the detail come the
skills the step runs with and the checks it has to pass, side by side, which a finished step shows
only if it carries checks. The evidence (the last run of each check, the commits) is a drawer under
the header, open on a claim and on a failed check and folded otherwise, so no column is kept for
it. With the list hidden on a pane 1100px wide or more, the page gains a rail beside the detail
that holds the history of the step (created, each send-back, the session, the claim, the
acceptance), the evidence and the setup, and the chips stop being buttons. The dock holds Accept
and Send back on a claim, and Mark done myself alone on an open or running step; a done step has
none. The session key is in the task page's header only, so the dock keeps to decisions about the
step. A task handed in whole shows its own decision, Accept task or Send back, in the same place. Nothing but a person marks a step done, and Claude moves a step only up to
claimed. The list and the frame share the step editor, so a title or detail typed in the frame is
saved as it was in the old checklist.

With a draft selected, the frame holds the **draft** (`StepDraftPanel`), the same frame a step uses.
The title is a field saved as it is typed; the facts line says Draft, its place among the drafts and
the Write and Read switch; the keys step to the previous and next draft (J and K). The body is the
For you | For session switch over the guide or the detail, then the setup: skills, the session (Join the session above or New session), the checks and,
for a draft from a proposed flow, its routes, read-only. The dock holds Delete draft and Promote to the
plan, which waits for a detail. A task with only drafts has no overview, so its first draft is open.

**Changes** reads what the sessions changed in the application as a code review (`TaskChangesTab`).
The first read gets the file index from `GET /api/tasks/{id}/changes/index`. While it settles, the
panel stays quiet for 200 ms, then shows a loading message if the read is still pending. A clean
task shows the empty state, and a failed first read offers **Try again**. A track along the top picks
what is compared: **All changes**
(each file as the logged commits left it), a **repository** (only when the task changed more than
one), a **step** (the commits logged against it), one **commit**, or a **working tree** a session has
not committed yet (indigo, with a pulsing dot), one per repository. The track has a fixed height
and scrolls horizontally when its controls exceed the available width. A file tree on
the left lists every file of the task as folders that open and close, with its added and removed lines in
the chosen scope (a folder shows the sum of the files below it); a folder that holds only another
folder reads as one element (`rekall-core/src/commit/model`), as an IDE compacts empty packages, and
the arrow keys move through the rows and open or close a folder;
a file the scope does not touch stays listed as "not in this" and opens All changes when pressed.
With several repositories the tree and the column open each group with the repository's name and
its own totals; with one, nothing is added. Files are told apart by repository and path.
The column on the right loads up to eight files at a time from `POST /api/tasks/{id}/changes/files`.
The index supplies the whole tree and scope totals up front. Scrolling near the end or pressing
**Show more** fetches the next window, and selecting a file fetches its own window directly.
A failed batch can be retried in place. Batches read the same captured patches as their index.
The file rail keeps its rows and their counters mounted when the scope changes. The browser
can skip drawing diff rows outside the viewport while keeping their text searchable.
If that snapshot expires, the panel keeps the visible diffs while it reads a fresh index and
replaces the requested windows. Each file has a sticky header: **Split** (old file
beside new) or **Unified**, real old and new line numbers, the words an edit changed marked inside
a changed line, and keyword and comment weight with no new palette. In All changes and a step each hunk
carries a chip with the commit, step and subject that made it, and pressing it reads that single
commit; in a single commit a file also touched by other commits says whether they came earlier or
later and links back to the net result. **Viewed** is the reader's own mark: it folds the file and
counts in "N of M viewed", kept in the page only, and accepts nothing. Keys: `j` and `k` between
files, `v` viewed, `u` split or unified, `a` all changes. Unchanged lines between hunks are not
expandable, and an epic has no Changes tab.

A tab with nothing to show draws the same centred empty state (a title, one sentence, one action): Changes (Reload), Wrapup (Write it yourself, with the `/rk … wrapup` command), Notes (Add information) and Deviations (a sentence). Patches that could not be read are one line of Muted text naming every commit, since nobody can act on them. The other tabs hold the panes the console had, with the title row left to the page header. Wrapup
keeps its author and age, the freshness tag, Versions, Wrapup here and the editor. Notes is a list
of the task's notes (a ring marks one loaded on request, Add information, Delete) beside the note
pane. Description keeps the review bar, Fix wording and the revisions; on a task that belongs to an
epic a card names the epic. An epic opens **Overview** at the existing Description address. The task table takes the main column (each task shows its stored status, with the unlabelled work glyphs beside it when a session works it or a claim waits), with aggregate progress above it and the editable shared
description beside it. A narrower pane stacks the description below the table. A task's page
offers **Convert to epic**, which lists what is carried over, the tasks the steps become (how many are Done and In progress, and the commits that move with them) and what is deleted before it converts.
Time shows tracked time, sessions and tokens with the timer (a plain key: Start, Resume or Pause) and the log of sessions.
Deviations opens on the first and walks them by step. A task selected elsewhere (search, the review
queue) is followed to its page, on the tab that shows the pane it asked for.

## Review

Review (`ReviewPage`, mockup `.impeccable/mocks/review-split/index.html`) is one section split into two route-backed `SubNav` tabs: **Claims** (`/review/:key?`, `ReviewClaimsPane`) and **Knowledge** (`/review/knowledge`, `KnowledgeReviewPane`). The sticky header shows the combined waiting total over the two tabs, each with its own count; `Previous K` and `Next J` sit in `SubNav`'s trailing slot on Claims only.

**Claims** lists claimed steps and tasks handed in whole, oldest first, with a filter matching company, project, task, step or anchor. A row leads with the task title. Its step, company and project, anchor with a copy key, and claim age identify the piece of work. Checks, commits and deviations appear as facts when present.

Only the open claim shows **Accept** (the tab's one amber key) and **Send back**, beside the step brief or the task wrapup. Previous passes, check output, commits and deviations stay in the claim. The adherence line and a link to the task are below the evidence. At 1180px, checks and commits can sit beside the brief. The open claim has its key in the URL. After a decision the next waiting row opens in the current filter. With auto-advance off, the next row receives focus and opens when selected.

**Send back** opens a feedback form. Step feedback becomes the next pass's detail, and the previous brief moves into pass history. Feedback on a task handed in whole appears in the next task context. The last decision has an **Undo** key in the Claims toolbar, including when it clears the queue. Undo restores the claim and its original waiting time. For a sent-back step it also restores the brief and removes the pass that the send-back created. The server checks that the saved decision is still current before it restores anything. When zero claims wait while knowledge changes remain, `/review` stays on Claims (preserving Undo) and links to `/review/knowledge`.

**Knowledge** (`/review/knowledge`) loads pending counts directly on mount, refreshes on `knowledge`, `project-section` and `project-component` frames, and filters waiting projects by company, project, source task code or change verb/title. Each project card pairs project title and company name with its waiting count, restructure cue, `N out of date` badge, `task:` chips, compact pending-change preview rows, and **Review N changes** into `/projects/:id/knowledge/changes` — amber on the first visible project card only, slate on the rest. When zero knowledge changes wait while claims remain, it links back to `/review`; when neither waits, either tab shows **Nothing waits for you** (`ReviewEmpty`).

J and K move between claims, A accepts the open claim, S opens its feedback form, and U undoes the last decision. Claim shortcuts and `:key` URL syncing live inside `ReviewClaimsPane`, so `/review/knowledge` never redirects to a claim or triggers claim actions. Review shortcuts are paused while typing or while a dialog is open. The task-page send-back confirmation remains configurable in Settings.

### Run queue

The queue panel puts the current state and its reason over the order. The task picker sits above the
rows and opens the launch dialog with provider, model and effort. The rows wrap long task and step
names, show the saved launch settings, and keep move, remove and watch next to the work they affect.
A row using both account defaults shows them once. The footer keeps start, schedule and stop in view.

At a usage ceiling the status names the reason and the resume time. The header dial shows a pause
mark, and the beacon carries the resume time. The aside labels the readings displayed by the gauge
as Claude Code account windows. The queue checks the provider for the task it is about to start.
An active ceiling stays editable when a reading is unavailable. The gauge is hidden when the
limit is off.

## The other sections

**The tree screens.** Projects, a project's summary, Companies, Connections, Time and Settings are one shell
(`TreeShell`): the console header (`ConsoleHeader`, the screen's say in it) over a tree and a pane, kept current by `useConsoleLiveUpdates`.
The approved composition is `.impeccable/mocks/company-tree/index.html`. The four catalog addresses are children of
one route (`CatalogShell`), so the tree, its search and its folds stay while the pane changes, and the `/rk` field
reads the anchor of the company or project in view. `CatalogTree` lists **All projects**, each company with the
claims waiting in it (or how many projects it holds) over its unarchived projects, a dot on a project a session
is working, and a **Connections** branch grouped by kind, folded until a connection is in view, with a yellow dot
where a credential is missing; its search narrows all three, and its foot starts a company or a connection.

All projects and a company show a figure strip (to review, in progress, open, done, tracked this week, tokens:
`lib/project-figures.ts`) over `ProjectsTable`: status segments (archived projects only under their own), columns
that sort when pressed, the most claims first until one is (`lib/project-sort.ts`), a composition bar, and a delete
key on All projects. The one amber action of All projects is **Review N** (to Review) while anything waits, and
**New project** takes the key only when nothing does; **New project** is otherwise a plain key. A company band
carries a pulsing indigo dot while a session works under it and its review count as amber text; the pill belongs
to the project rows. Where the table shows anchors (a company, or the By company view) the second column is as wide
as the longest anchor needs (`anchorTrack`, 120 to 260px), so an anchor to paste is never cut; a project that is
not active says so in a caption under its name, and an empty table shows no status segments. A company adds Edit,
Delete, New project and **Shared connections** (`CompanyConnections`:
kind, name, address, credential, who uses it, and **Share a connection**). A company is found by its name, so a
name with a space is written quoted, `company:"Acme Robotics"`, wherever its anchor is shown (`companyAnchor`).
A project node opens its summary (`ProjectSummaryPage`): the figure strip, the folder, the tasks waiting for a
decision and the ones in progress, each with its stored status and the unlabelled work glyphs beside it (a group
with nothing in it is not drawn, and a project with neither says so once), and beside them a Sections ledger (`ProjectSectionsLedger`, rows from `lib/project-sections.ts`) with a link
to each of the project's pages. Its headline action follows what waits: **Review N waiting** (amber, opens the
Tasks page on Needs me) while a task is claimed, a plain **Open tasks** otherwise.
`/connections` is a table under three filters (company, kind, status);
`/connections/:id` shows the credential, who it is shared with and the access log. The sheet and the companies
dialog are opened through `useConnectionSheetStore` and drawn once by `ConnectionSheetHost`.

**The header stays, the screen changes.** The `/rk` search, the status capsule and the tools are built once by
`ConsoleHeaderHost`, beside `AppHeaderChrome` in `Bootstrap`, and no change between working screens rebuilds them. A
screen only says where it is: `ConsoleHeader` renders nothing and hands the host its anchors (`useHeaderAnchor`).
Screens that draw their own header (`AppCatalogHeader`, routes marked `customHeader: true`) hold the header slots
until they finish leaving so the two headers never collide. Every change of screen animates only what reloads, with
`<Transition name="route-pane">` and immediate leave (`@leave="(_element, done) => done()"`): the page behind the
router view, the catalog pane inside `CatalogShell`, the settings pane inside `SettingsPage`, the task, review or
session pane inside `App.vue`, and the Library panes inside `DiagramsPage`, `ExportsPage` and
`ClaudeResourcesPage`. Within a task and Security, the incoming pane uses the `route-pane-in` CSS animation.
The Security overview stays mounted while a project or advisory view is visible.

**The project page** opens with a scope bar and a header that is the same on every working
screen, the `/rk` search and the status capsule (`ConsoleHeader`). The title is the project switcher
(`ScopeSwitcher`): a search field, the **pinned** projects (`pinnedProjects.store`, three at most, a star on every
row; a pinned or recent row names its company, since two companies can hold a project of one name), the projects opened last that are not pinned (`recentProjects.store`, five kept in `localStorage`, three
shown), then every company with its projects, folded except the open project's company (all of them when nothing is in
view and there is no pin or recent to lead with) and unfolded while searching; archived projects are left out unless open.
The same switcher is the **header's project key** on every screen (`HeaderProjectSwitch`, beside the history
arrows): it names the project of a project page, the open task or the console's scope, records it as recent, and a choice keeps
a project page on its tab and otherwise opens the project's page.
On a project page a choice goes to that project on the tab already open. What each page does with a choice
is the page's; the switcher only hands back a `ScopeTarget`. The project page is a route per tab (`/projects/:id/:tab`): Tasks (the ledger
narrowed to the project through `projectTasks.focusProject`), Blueprint, Knowledge, Diagrams,
Deployment, Connections and Settings; Blueprint and Deployment keep what the old page held beyond
the mockup's six. The **Diagrams** tab (`ProjectDiagramsTab`, mockup `.impeccable/mocks/walkthrough/index.html`)
counts the project's diagrams, checks drift against the project folder on open, carries **Import**,
**Generate** and **Explain code** pre-scoped to the project, shows pending generation and reconciliation
cards above the grid, and opens a diagram or walkthrough full-screen at `/projects/:id/diagrams?diagram=<id>`
(hiding the scope bar, project tabs and working-set bar, with a back key returning to `<Project> · Diagrams`).
Walkthroughs live on **Project → Diagrams** and **Library → Diagrams**. A walkthrough linked to a
task can show its task anchor in the viewer. Explain code and Generate can record a task as the
origin, and reconciliation opens on that task when the diagram has one.
The company is named beside a project in the
projects table, on the project page, the project summary, the ⌘K palette and the task composer's project menu.

**The Knowledge tab** (`features/knowledge/`, mockup `.impeccable/mocks/knowledge/index.html`) is a rail beside
one pane. `KnowledgeTab` picks what the pane shows from a `KnowledgeAddress` read off the route
(`lib/knowledge-address.ts`): a page (`ProjectSectionPane`), a component (`ProjectComponentPane`), the
project-wide Where to find it list (`EntryLedger`), a record's versions (`KnowledgeHistory`) or, with no page,
`KnowledgeFirstRun`. The rail (`KnowledgeRail`, 264px, 232px under 1280px) pins the Where to find it row and
the Waiting changes row above a segmented **Pages | Components** switch (`KeepAlive`-backed, mockup
`.impeccable/mocks/components-refactor/index.html`) so either `ProjectSectionRail` (a mark on each page a waiting change rewrites or removes) or
`ProjectComponentRail` takes the full scroll region above the pinned `KnowledgeUpkeep` foot, whose tube is muted at rest, gold while a
scan session is live and green once every worked task is read; a refusal under the foot's keys is muted text, not a warning. Opening a page or a component flips the switch to match, while toggling it by hand leaves the open pane in place and preserves folded areas and filters. `ProjectComponentRail` groups components by the folder that holds
them (`lib/component-groups.ts`, mockup `.impeccable/mocks/component-groups/index.html`): the parent path below the project
folder (shown in monospace), `Project root` for the folder itself, the parent's name for a component outside it. A folder with one component makes
no group and its component is listed after the groups with the folder as a hint; components that all share one folder stay a
plain list. With fewer than 9 grouped components every group is open, with more only the one holding the open
component; a folded group holding it is raised, and Fold all / Open all sits in the header. Filtering opens every group
with a match, counts them as `N of M` and offers a one-click clear button. A page is prose beside a 372px margin column
holding its entries (`EntryColumn`) and its outline; under a 920px pane the column moves above the text without
the outline, the ledger drops its Page and From columns and a version comparison becomes one marked column. Deletes
of a page, a component or an entry are asked in place (`KnowledgeConfirmBar`). The prose is left aligned
and uses the shared Page width presets for its maximum width within the available column. Pages and components
keep their stores in `features/project/`; entries, coverage and versions have theirs in `features/knowledge/store/`, read again on the
`project-section`, `project-component` and `knowledge` frames of the event stream. The Blueprint tab opens the
same history view for the blueprint, and its **Generate** key (`BlueprintGenerateAction`) opens a `BLUEPRINT`
session through `useKnowledgeSessions`, refused like the Knowledge tab's keys while the project has no folder. The project's **Settings** rail ends on a **Knowledge** pane
(`KnowledgeSettings`) with two switches, **Propose knowledge when a session finishes** and **Review what sessions
write**, each saved as it is switched (`SavedSwitch`, in `components/ui`). While the second is on, the **New** menu's hints and the
messages of **Autoconfigure** and **Scan folder** say that what the session writes waits for review. The **Claims** pane before it (`ProjectClaimsPane`) holds the project's checks (`ProjectChecksEditor`) and one more `SavedSwitch`, **Approve a claim at once**, which saves `autoApproveSteps`.

**Changes** (`ChangesPane`, mockup `.impeccable/mocks/restructure-history/index.html`) is one title over two tabs, **Waiting** and **Restructures** (`SubNav`), with the number on trial beside them. **Waiting** (`/projects/:id/knowledge/changes/:changeId?`, `KnowledgeChanges`) lists a project's proposed
changes as cards, one open (a restructure's waiting changes are one card, `RunGroupCard`, with **Apply all N**, which applies them to be tried): the one the address names, else the first. A card says what it does and to what, why,
and from which tasks; open, it shows what accepting would do (`lib/change-detail.ts`): a text coming or going with
the entries a removal takes, the fields of a new record, or the two sides of a rewrite (`VersionComparison`, one
marked column in a detail narrower than 760px). An out of date change is compared with the record as it is now and
cannot be accepted; an entry waiting for its page leads to that change. The head holds **Reject all** (asked in
place) and **Accept all**; a refused decision stays on screen with the server's reason and **Show it**. Settled
changes fold away underneath, an accepted removal with **Restore**. `changes.store` holds each opened project's
list and the counts of all of them, and reads the list again after every decision, refused ones included, and on
the same three frames.

**Restructures** (`/projects/:id/knowledge/changes/restructures/:runId?`, `RestructureRuns`) lists the project's restructures, the
latest first, beside the one picked (`RunDetail`). An applied restructure is **on trial**: the pill is the session's indigo, a
note says it is not final, and the one amber key is **Keep all N**. Each change (`RunChangeRow`) opens to compare what it
replaced with what it wrote, and offers **Keep**, **Revert** and, once reverted, **Apply again**. A revert that takes later
changes of the run on the same page with it, or replaces a page edited since (**Edited since**), asks in place first and names
what goes; a change the server refuses to revert says why and offers no key. **Revert all** asks in place too. Only the latest
restructure can be reverted; older ones stay readable. A page a restructure wrote shows `RunNotice` under its header with
**See the change**, **Keep** and **Revert**, and a mark in the rail (`StatusPill` tone `running` on the **Changes** row).
`runs.store` reads the runs from `changes.store` (`restructure-runs.ts` groups them by `runId`) and sends the moves
(`runs.api`); `useRunDecisions` holds a move's refusal and toast.

The count of waiting changes shows in four places: the rail row, the Knowledge tab, a header segment
(`KnowledgeCountSegment`: the sum over every project, leading to the project in view, else the only one with
changes, else `/review/knowledge`) and the **Knowledge** tab of Review. A page with a waiting change says so under its header (`PageChangeNotice`).
Only one thing is amber: the open card's **Accept** on the changes view; the tab count only while the tab shows no
amber key of its own (`KnowledgeTab` reports that through its `amber` event); the header segment never.

**Time** is `/report`, `/calendar` and `/provider-report`, with a tree headed by **Hours** and **Provider
tokens** (`TimeSwitch`; the second is [its own section](#provider-tokens)). Hours is one screen for
`/report` and `/calendar` (`TimePage`). Its tree is a month (`MonthPicker`: a week
number, a day or the month's name picks the stretch, a bar under a day says time was tracked, **Today** returns to
the week in progress) over a tick per company; the stretch and the view live in the address
(`lib/time-selection.ts`). The report is five figures, a bar per day against the workday goal (`ReportRidge`; a bar
opens its day) and one table of company, project, task and closed steps (`ReportLedger`), with **Steps** and
**Copy as markdown**; the grouping is `lib/time-report.ts`. The calendar is a month grid (`MonthCalendar`) with each
day's longest tasks in their company's colour and a total per week. A day opens in the pane (`DayPane`) with its
projects and tasks and the keys to the days around it and to its week.

**Library** has Diagrams (a cross-project gallery grouped by project with company names and drift chips,
opening into the three-pane `WalkthroughWorkbench` or full-bleed `DiagramViewer` with drift and reconcile
controls, sharing `useDiagramWorkspace` and `DiagramModals` with `ProjectDiagramsTab`), Exports (grouped by
company and project) and Claude files (a tree of Memories, Skills, Commands and Agents with
an editor, skeleton loading and retry on error). **Security** is the overview with its alert banner, the Needs attention list and the
project rail (and narrow view picker, both naming each project's company). **Settings** is a screen at `/settings/:section?/:topic?` whose tree lists the sections in four groups and narrows
them by a search of their names and what they hold (`matchingSettingsGroups`), under the key `Settings` in the
menu. Workspace: General (the databases), Data and backup. Work: Developer profile (who the developer is, what they
know and want unpacked and how to explain to them, saved on the server and read by every session's context;
`DeveloperProfileSection`, `useDeveloperProfileStore`), Sessions and run queue (below), Review and notifications (open the next item after a decision, confirm before sending work back, notify while Rekall is in the background), Time and usage
(the workday goal the report's dashed line reads, the percentage the usage meter warns from). Connections is not a section: it has its own screen, reached from the menu. A search that finds nothing offers to show every section. Console: Appearance
(density, which is the project task ledger's, motion, text scale), Keyboard. Reference: Help and About. Help lists its topics (Load, Tasks,
Steps, Wrapup, Notes and pages, Revisions, Diagrams, Security, Outside Rekall) under its own tree entry, each a `:topic` address:
the `/rk` commands of the topic with the MCP tool each calls, the tools a session can be asked for directly, and for a session
outside Rekall requests to paste. Project label and Task code fill every command and request, and a search finds across topics;
the catalog is `settings/model/help-context.ts`. The browser-side choices live in `usePreferencesStore`, saved in
`localStorage` through `common/config/ui-preferences.ts`: Reduced motion sets `data-motion` on the
document (`reduced` also when the system asks for less motion), where the stylesheet drops the loops and keeps every state change; the text scale is the
document's font size; every send back goes through `sendBackGuard`. A session's concurrency, terminal
command and retention have no home in the server's settings and are not offered.

**Sessions and run queue** puts a setting where its reach is. **Both providers** (`SharedSessionSection`), across the
whole width, has the default provider and the session view as segmented keys and the MCP server address both register.
Under it Claude Code and Codex are two `ProviderPanel` columns whose subgrid rows line up (connection, model,
reasoning effort, permission switch, what the run queue does with them), stacked under 1100px; neither is hidden by the
default chosen above. Only a stale registration's **Repair** is amber. **Protections** closes the section. The run
queue panel groups its settings the same way: Both providers (session view, parallel sessions), Claude Code, Codex.

In the Claude Code column (`ClaudeModelFields`) the select speaks the CLI's names and the line under it says what a new
session gets: the `--model` value, the version an alias starts today, or that the CLI does not list the saved value. A
resolved id joins the option's name only when the name does not say the version. Reading the models never disables a
field; a failed read keeps what was offered and puts **Retry** in that line, which hands focus back to the select. The
effort line names the model when it takes no effort, does not offer the saved level, or says nothing about levels.

**Data and backup** is three titled panels: **Unused images** across the whole width, then Backups and Langfuse
(`PictureCleanupPanel`, `usePictureCleanupStore`). At rest the first is one line saying what it finds and the key
**Find unused images**; while a run goes on it is a gold progress bar with its percentage; a result is a preview of every
unused image (thumbnail loaded as it comes into view, file name, folder, size) in a list that scrolls on its own, so
**Cancel** and **Delete N images** stay under it, the total in the panel's header. Deleting asks first and says the files
are gone for good. An empty result, the end of a deletion and a failure are that one line again. A run is followed from
the moment the console loads, so its end raises one toast on whatever screen is open (an error toast on failure), and a
system notification when the window is hidden or unfocused, under the Notifications switch. Toasts are drawn once, by
`Bootstrap.vue`, over every screen.

Every screen shares the ledger vocabulary: the status pill, the plan tube, anchors as copy buttons,
sub-navigation tabs with counts, the step seal and the same motion. Reduced motion drops the loops
(the running comet, the tube sheen, the orb pulse) and keeps every state change visible.

## Labels

The kicker above a title, "Description", "Time", "Tracked this week", a form-section label in a
dialog, a company name in the scope popover, was tracked-out capitals everywhere. It is now
ordinary case in the shared `eyebrow` utility, a hair of tracking and nothing more, so it names
its section without shouting over the content beneath it. In the writing tabs of a task (Wrapup,
Notes, Description) it is preceded by a 3px accent tick, the same mark on all of them, which is how
you tell at a glance which surface is on screen. Raw status enums that used to be printed as-is
(`PAUSED`) now go through their label map (`Paused`) wherever they are shown.

The filed tone is a muted verdigris, `--color-filed`. It is deliberately neither the green of a
live `DONE` status nor the grey of disabled chrome: a shelf of finished tasks should read as an
archive, not as a list that has gone dim.

A tag badge (`tag-chip`) is the tag picker's quiet key: a neutral face warmed a few percent by the
tag's colour, a tinted hairline, and the colour itself carried by the glowing icon.

## Skills

A skill is a chip, `name · arguments`: the name in monospace, the arguments after a dim dot in
the text face, cut with an ellipsis before the name is (the name keeps its width, up to 26
characters) and whole in the chip's tooltip. The task bar, the step panel, the new-task dialog,
the tag editor and the line that adds a step all draw the same chip, so a skill reads the same
wherever it is assigned. A skill the owner holds is a solid chip: its name and arguments are one
button that opens the catalogue on that skill's arguments, and its cross takes the skill off. A
skill a wider scope already brings (the task's and the tag's, on a step) is a dashed chip that
shows its arguments too, and is read-only: changing it is done where it is assigned.

The catalogue is the one place a skill is chosen. Ticking a row opens a field under it, "Arguments,
optional", capped at 300 characters like the server; unticking removes the skill with its
arguments. Ticking is a save of the owner's whole list, but arguments are saved when the field is
left, on Enter, or when the panel closes, never per keystroke: Enter ends the typing and gives
the keyboard back to the filter, it does not tick the highlighted row. A blank field is no
arguments. Opened from a chip, the panel puts the keyboard on that skill's field. A skill that is
no longer under `~/.claude` is listed on top with its own field, so its arguments can still be
read and changed. A name a wider scope brings is ticked and locked ("already on the task") unless
the owner also holds it, in which case it is an ordinary row: the same skill with other arguments
is its own invocation.

The panel hangs from its button, above it when the button sits low, 380px wide and never wider
than the screen less its gutters, so on a phone the field spans the row under the ticked skill.

## Tokens, not values

Every size, corner, grey and tempo a component uses is a token in `main.css`, because values
picked one component at a time drift: the console had reached twenty-two font sizes, half of them
half a pixel apart.

| Token | Steps | Rule |
|---|---|---|
| Type, `text-micro` … `text-hero` | 11, 11.5, 12.5, 13.5, 15, 19, 26, 34 px | Micro is the floor and never prose. `code` and `kbd` are `max(0.92em, 11px)`, and a company monogram keeps 11px at any size. Body leading is 1.4; text inherits it, and the markdown panes set their own |
| Corners, `rounded-key` / `-control` / `-card` | 3, 5, 8 px | A button, chip or kbd; a field, row or icon square; a card, dialog or header capsule. A status pill, a dot, a switch or a gauge is `full`: a state never has a key's shape |
| Relief, `--shadow-key` / `--shadow-raised` | lip + contact; + a short cast | A key is a flat face with a one-pixel edge, a lip and a contact shadow; a raised card adds a short soft cast. Surfaces carry no gradient, inner shade or halo |
| Tempo, `--motion-press` … `--motion-slow` | 90, 140, 220, 320 ms | Press, hover, a pane moving, a seal. The seal, task mark and run dial choreographies keep their own timing |
| Curves, `--ease-enter` / `-exit` / `-move` | settle, accelerate away, ease both ends | Every transition and keyframe names one of them; none overshoots |
| Loops, `--motion-loop` / `--motion-spin` | 1.7 s, 800 ms | The breath of anything alive (seal core, dial, live bead, ledger sheen) and a sweep (spinner, dial ring) |
| `--color-text-subtle` | `#8c96a6` | 4.5:1 up to `surface-hover`, so small hints stay readable. Never faded further with an opacity modifier |
| `--color-session` | `#8a90ff` | 4.9:1 on `surface-hover`, so a session's name in that colour stays readable on a hovered row |
| Disabled | surface tone, `text-subtle`, hairline | A disabled key, field or add row drops to the surface tone and Subtle text (5.9:1), never to an opacity. A busy key (`aria-busy`) keeps its face |
| `--color-border-field` | `#5e6a82` | The edge of something you type into, 3:1 against the field's canvas fill; hairline separators keep `border` |

`tests/unit/design-tokens.spec.ts` fails on a bracketed font size or radius, a faded subtle grey,
a pixel `font-size` in a style block or a numeric `duration-*`. `TerminalPane.vue` is exempt: it
frames a real terminal and is left as it is.

Two components carry what every screen repeats. `AppDialog` is the one modal shell (backdrop,
`role`, `aria-modal`, Escape, focus trap and the modal gate); `common/a11y/dialog-stack.ts` makes
only the dialog on top answer the keyboard, so a confirm over a panel closes alone, and a dialog
that is not dismissible lets Escape through to the control inside it. `AppButton` adds `quiet`,
an `icon` size and `pressed`, which lights a toggle as `key-lit` and sets `aria-pressed`, so
toolbar keys stop being hand-built from the keycap utilities. A control drawn smaller than 24px
takes `hit-target`, which grows the pointer target, not the glyph. `DialogCloseKey` is the cross
in the header of every dialog, sheet and panel that is not an alert dialog (a confirm, Leave, Send
back keep their buttons and carry none); it is disabled while the dialog must finish first. Every
field focuses in amber, the cyan label field included.

The header is one 48px row (`--spacing-header`), a three-cell grid. The left cell holds Back and
Forward, the menu and the project switcher in that order. The menu key opens one row per page
(`AppNavMenu`); its accessible label names the page on display and sums the alerts, and each alert
shows beside its row. The centre cell, at most 620px, is the
`/rk` field: at rest it shows the open task's, project's or company's anchors as chips, and `⌘K` or a click opens
the switcher. The right cell opens with the provider selector and the status capsule,
centred together in the room between the `/rk` field and the header actions. The selector is a
`provider-keycap` tinted by `--provider-tint` for the provider it holds, with the model on top and the
effort beneath beside the mark; under a 30rem cell it folds to the 36px mark alone. An unavailable
provider repaints its edge in the warn tone (`--provider-edge`). Its 320px menu is headed "Next session
starts on": three provider tiles, the model rows with the value the CLI is started with in mono, the
effort as one notched scale in a well (or a dashed line saying why there is none), and a footer that says
the choice is saved for every new session and links to Settings. A choice keeps the menu open and ticks
the footer for a moment. On task, project and tree screens `HeaderStatus` (teleported
into `#app-header-status`, itself a `header-capsule`) fills the capsule with the account usage, the
run queue, the review count and the waiting knowledge changes (segments drawn with `status-segment`, parted by
hairlines), where review is the only amber segment because it is the only one asking for action. Other screens leave
the capsule empty, which hides it, and show the selector alone. At the right edge are the save
dot, Tags and Settings (`header-key`). The save state is a dot whose word is for screen readers and the tooltip. Each side
keeps at least 30rem (38rem from 1536px) before the `/rk` field grows past 240px. As its cells
narrow, the bar keeps the last anchor, shows the menu as an icon and truncates the project
name to fit. Each usage dial keeps its provider mark and percentage in a 40px segment, with reset
times and individual windows in its popover. In tight headers the dials narrow to 36px and the
queue, review and knowledge segments show only their icons. The right cell can take space from
the left to keep the dials visible, and three dials can also shorten the search field. The `⌘K`
hint disappears under 1100px. The queue segment opens the list of queued and running tasks.

The run queue shows a task's steps in two places, from one value (`runProgress(queue).steps`: the
steps that count, how many are settled, the current one; a claim settles a step because the queue
never waits for acceptance). The 22px `RunDial` replaces its comet with a ring of one slice per
step (`stepRing`, a pure geometry helper): settled in the accent, the current one in the lighter
`accent-strong` and pulsing in opacity on the 1.7s beat (the lighter tone alone marks it under
`prefers-reduced-motion`), the rest `border-field` hairlines, which hold 3:1 against the bar, and
one proportional arc above 12 steps. `QueueBead`'s open and not-needed rings use the same token. In the panel `QueueStepList` nests under the task row, title and
state only, with `QueueBead`'s marks; a not-needed step is a dashed ring with its title muted, and
claimed and accepted steps share a mark but are named apart for a screen reader. The disclosure
that opens it carries `aria-expanded`/`aria-controls` and a 44px hit area.

## The full-size chat

A chat session (a headless `claude` or Codex app server, see [terminals.md](terminals.md)) has no
terminal to draw: the console builds its transcript from the structured event stream, in
`rekall-ui/src/features/chat/`. The store folds each event into a timeline by `seq` (`foldEvent`,
idempotent, so a reconnect that replays an event changes nothing). Full-size chat and terminal
share a session switcher. The Diagrams and Security terminal drawers keep their own session lists.

One follower, mounted once by `Bootstrap` (`useFollowSelectedChat`), holds the only chat
`EventSource`, on screen or not. It is on the selected task's live chat, else on that task's ended one;
a task with neither keeps a chat on no task that was already followed. This is what keeps the sessions
capsule reading **approve**, the tab's activity bars moving and the browser tab title marked while a
chat waits. `ChatPane` reads the connection state from the chat store.

A chat is only ever shown full-size: it fills the area under the working-set bar at `/console`
(`ChatPane`, mockup `.impeccable/mocks/chat-tab/index.html`). It opens from its task's key; from
**Run here**, **Plan here**, **Plan a flow**, **Discuss**, **Refine** and **Replan**; from Security's
collect, assess and watch and Diagrams' **Watch**; and through the shared opener (`useOpenSession`:
the sessions list, the run queue's **Watch session**, a quick task, a wrapup line, a vulnerability
fix, **Open** in "A session is already open"). Generating or explaining a diagram, rewriting a
description, applying feedback, autoconfiguring, restructuring and scanning components leave the
person on the page, as with a terminal. The URL names a task's chat by its task and a chat on no task
by its session (`chat=…`), so a reload and Back work for both.

- **Title row.** The task's title, which leads to its page (the project's name, leading nowhere, for
  a chat on no task), the status, provider and anchors, **Sessions** and **Stop session**. The
  switcher labels live chats and terminals and opens either in the working-set pane.
  Stop session is available for a live chat. An ended conversation keeps its transcript.
- **Facts** (`ChatSessionFacts`): model, permissions, connections, context and cost, in a
  272 px column from 1060 px of width and in one strip under the title below that.
- **Conversation.** A column of 748px at most. A pending approval occupies the composer area and
  gives its request details a scroll lane. **Allow** and **Deny** remain in view beneath the details.
  An ended session has a compact read-only footer and can show that the next session is opening.
- **Tool calls.** An expanded file change (`ToolFileDiffs`) shows the full path and wraps long diff
  lines. Long tool output expands in its own scroll lane. Collapsed calls keep a one-line summary.
- **Empty.** The view reads the session list when it appears and when the task changes. A task with no
  chat reads "No chat session on this task" with **Run here**, and shows the terminal view if that
  opens a terminal. A chat on no task that left the list reads "This chat session has closed".

An approval is never answered or expired on the user's behalf: `ChatApprovalCard` shows the call
(with a diff for an edit, and the text of a command) and stays until a `permissionResolved` event arrives. Whether the session is
waiting is read from its own timeline once it is followed, because the flag on the stored session
list is only refreshed on load and focus and would go stale after the answer. Stop sends the
interrupt and the session keeps answering. In the approval card `Y` allows and `N` denies; in the
message field `Enter` sends and `Shift+Enter` breaks the line.

### Terminal sessions

The full-size terminal uses the task title, provider, anchor and connection state in the same order as
chat. The next line shows the working folder, permissions and connections. Long paths wrap. The
session switcher opens another live chat or terminal. When the PTY exits, its output stays readable
with a visible exit message and the actions **Restart** and **Close output**. The terminal float
names the task first, then the provider and state. **Minimize** leaves it running in the dock.

## Scroll lanes

A page, or a pane that swaps its content for another (a tab, a view), scrolls with `page-scroll`
(`overflow-y: scroll` and a stable gutter) instead of `overflow-y-auto`, so its scrollbar's lane is there
before the content needs it. With `auto`, a short tab and a long one differ by the lane's width and the
centred column shifts sideways when the scrollbar comes or goes; the desktop's web view does not always
honour `scrollbar-gutter` alone, which is why the utility also forces the scrollbar.
