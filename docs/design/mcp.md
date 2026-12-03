# MCP server

Transport: HTTP on the same process as the UI.

```bash
claude mcp add --transport http rekall http://localhost:47355/mcp
```

Twenty-eight tools: six read and twenty-two write. `rekall_context` reads, taking one string:

```json
{ "anchors": "task:VG-12" }
```

`rekall_wrapup` writes, taking the same anchors and the text:

```json
{ "anchors": "task:VG-12", "body": "## What it does\n..." }
```

`rekall_step` moves one step of a task along its line, taking the anchors, the step's number or
title, and the target state:

```json
{ "anchors": "task:VG-12", "step": "3", "state": "running" }
```

`state` is `running`, `claimed` or `open`. It refuses `done`, and refuses a step a person has
already accepted: reopening one is a console decision.

`rekall_record_commit` logs the tip of the project's repo folder, or an earlier hash, against a
task or one of its steps; `component` names a project component to read that component's
repository instead. On a project set to auto-commit, `rekall_step` with `claimed` (and
`rekall_wrapup` on a task with no checklist) commits the folder itself; both take an optional
`commit_message` the session writes, a Conventional Commits subject and a few sentences of body,
and without one `CommitMessageGenerator` draws the message from the step's detail or the wrapup.
No commit message lists files.

Before either claim the project's checks run (`CheckExecutionService::run_for_step_claim`, and
`run_for_wrapup_claim` for the wrapup of a task with no steps; a wrapup on a task with steps runs
none). They run one at a time, the project's first, and the first red one refuses the call with a
`ToolError::Failure` naming it and the end of its output (`claim_gate::admit` in `rekall-mcp/src/check/`):
the step stays as it was, a refused wrapup is not written, and nothing is committed. A green run
adds a `Checks passed: ...` line to the answer. A refusal produces no `outcome`, so a flow does not
move. The checks are written only by the console: no tool creates or edits one. The server sets no
timeout on a request, so a claim lasts as long as the sum of its checks' timeouts; the one limit is
Claude Code's own wait for an MCP tool call.

`rekall_propose_step` adds one step to the tail of the checklist, open and ready to work. With
`draft: true` (which `/rk … plan` does not pass; a person asks for it) it stays a draft instead: not work, off the
checklist a session reads until a person promotes it. A `Staging` value carries the choice into
`TaskStepService::propose`, which promotes the new step and keeps the drafts behind it. None of the proposal tools takes a provider: `TaskStepService::insert_in` stamps a step that opens a session with `task.last_work_provider`, the provider of the session that last worked the task, so every entry point behaves the same, and `rekall_context` renders it on the session boundary as `(opens a new session, provider: Codex)`. A title the
task already has is refused so a second plan does not double the checklist, and a task holds at most twenty
drafts (open steps have no such cap).

`rekall_propose_flow` is the same choice for a task whose work branches or loops: `/rk … plan` calls it
once, without `draft`, with every step and its routes, when a step's outcome decides what comes next. The
plan is checked whole and written in one transaction, so a refused plan leaves nothing on the shelf (4.3
in [workflow.md](workflow.md)); `FlowProposalService::propose` lays it as drafts and, for `Staging::Ready`,
releases them in the same transaction. The tool text asks the model to choose checklist or flow first and,
for a flow, to work out each step's arcs: what can end it and where each outcome goes.

`rekall_replan` is how a session redesigns a task that already has steps. `FlowProposalService::replan`
checks the plan whole once it has been rebased over the steps that stay (`FlowPlan::following`, then
`FlowPlan::check_as_written`: a flow when any step has a route, a checklist otherwise), then in one
transaction deletes the task's draft and open steps (`TaskStepService::clear_unstarted_in`)
and lays the plan with `lay_in`. `TaskStepState::unstarted` is the one rule for what a session may delete:
running, claimed and done steps carry a run, work waiting for review or work a person accepted, so they stay
and the new steps follow them. A flow is laid after the steps that stay once none of them is running (its `to` counts the whole checklist, a route into a kept step is refused, and the flow begins at the first new step);
a title a staying step has is refused; either refusal leaves everything as it was. `rekall_delete_step`
(`TaskStepService::remove`) deletes one draft or open step by number or title under the same rule, renumbers
the rest and drops the routes that touched it.

`rekall_read_steps` and `rekall_edit_step` let a session reword a step still to do. A context is not
enough for that: it counts drafts without showing them and expands `[[...]]` references in open
details, so a rewording taken from it would store the expansion. `TaskStepService::read_unstarted`
answers the draft and open steps in order, each with its checklist number, title, state, routes (a
route names its target by that number) and the detail exactly as stored. `TaskStepService::rewrite`
changes the title, the detail or both of one of them, named by number or title; `detail` replaces the
whole text. It leaves state, position, routes, passes, skills and checks alone, announces the
checklist so the console redraws it, and refuses a running, claimed or done step, a call with neither
part (a blank one counts as not given) and a title another step of the task has. It exists because
`rekall_replan` would drop the skills, checks, routes and places of the steps it lays again. The tool
text keeps it to `/rk … discuss` and to a person asking for an edit: a departure from the plan is
`rekall_deviation`, never a rewritten detail.

`rekall_create_task` creates a task in the project its anchor names, with an optional description and
up to twenty steps, in one transaction. `TaskAuthoringService` in rekall-core is its only path: the
console's `TaskService` in rekall-console stays the one that edits, reviews and deletes. The task starts
`TODO` and its steps start open: a task asked for in one call is meant to be run, so there is no promotion
gate here, as with `rekall_propose_step` and `rekall_propose_flow` unless they are called with `draft: true`. A step carries what a flow step does
(`routes`, `max_visits`, `new_session`); the service lays the plan as drafts through
`FlowProposalService::lay_in` and releases them with `TaskStepService::release_drafts_in` in the same
transaction, so a task with any route is checked as a flow (`FlowPlan::check`) and one without as a
checklist (`FlowPlan::check_shape`), and a refused plan creates nothing. A label
the project already uses is refused rather than suffixed, so an anchor never changes under the session.
It publishes `task-created` on the event stream and the console reloads its task list. `kind: "epic"`
creates an epic, refused with steps before anything is written, and `epic` files the new task under an
epic of the same project (`TaskBrief`).

`rekall_join_epic` files an existing task under an epic: `EpicMembershipService::join` in
rekall-core, the one write a session makes on a task it did not just create. It checks
`require_joinable`, moves a task between epics and names the one it left, never takes a task out of an
epic and never changes a kind, and publishes `task-created` so the console reads its lists again.

`rekall_description` replaces the description of one task: the anchors and the `body`, the whole new text. `TaskDescriptionService::replace` in rekall-core writes it and nothing else on the task, a blank body or one over 100000 characters is refused, and it does not go through the console's revision tracking, so a rewrite opens no revision and nothing keeps the old text. A session calls it on `/rk … rewrite` and while discussing, when it folds what was agreed into the part about the work still to do. When the text changes it publishes `TaskStreamEvent` in the same transaction (the `task-created` frame), so an open console reads its tasks again; without that it would keep the old text and its next task update, which sends the whole task, would overwrite the session's. An unchanged text publishes nothing.

`rekall_read_sections` is the read side of `rekall_project_section`: a context lists a project's
sections by title only, so this is the only way a session reads one. `ProjectSectionService::read` lists the titles by context, with how many
Where to find it entries each page holds, or returns one section by title ignoring case followed by those entries (name, environment,
address, note, the label of the connection that reaches it and the task that added it); a title the project lacks is refused with the
titles it has. No tool writes an entry directly: the console does.

A text that shows a picture holds an address (`/api/images/...`) that a session cannot open. `rekall_context`,
`rekall_read_sections`, `rekall_read_components` and `rekall_read_steps` then end their answer, once, with
`<pictures folder="/abs/database/folder/images">`, which says that `/api/images/<path>` is the file `<folder>/<path>`
(`SessionPictures`, rekall-core `context/`). The addresses are never rewritten: a session that saved a rewritten
text back would store a file path. There is no block when the database is not a file, and `ContextSizeService` counts
it as a part of its own. Reading the folder without a prompt is the session's settings
([terminals.md](terminals.md)).

`rekall_component` writes one component of a project: `anchors` name the project (a task of it beside, when the session
works one), then `name`, `folder`, a `summary`
(at most 500 characters, the only text a context carries) and the `description`, a markdown page whose headings the tool's text lists (Purpose,
Responsibilities, Stack and layout, Interfaces, Depends on and Used by, Configuration and data, Run and develop, Adding a
feature, Flow, Gotchas). `ProjectComponentService::write_in` in rekall-core rewrites the component with that name (ignoring
case) or, failing that, the one holding that folder, keeping its name and place, and otherwise adds one last; a relative
folder is taken from the project's. It publishes a `project-component` event so an open console lists the component while the
session works. Reordering and deleting are the console's, in `ProjectComponentCatalogService`. `rekall_read_components` is its
read side: without a `name` it lists the components with their summary and the size of their description, with one it returns
that component whole. `/rk project:<label> components` is the playbook a scan session follows (`.claude/rk/scanning-components.md`).

`rekall_search` is how a session learns that earlier work exists before redoing it: a context only
holds what it was handed. `SearchTool` calls the `SearchService` the console's search bar uses, or
`search_in_project` when a `project:` anchor comes, and answers with an index only: the kind, the
title, the anchor to pass to `rekall_context` (`SearchHit::context_anchor`, a `note:` anchor for a
note) and the excerpt, at most eight hits per kind. A knowledge page or a Where to find it entry is
found too: its line names the project anchor and the page title, and says to read the page with
`rekall_read_sections`. A term under three characters gets a message, not an error, and no note or
page body leaves beyond its excerpt.

`rekall_note` writes a new note onto one task, taking the anchors, a `title` and the `body`.
It is what a session uses for output worth keeping that is not the state of the implementation:
what a step asks to keep, or the note a task exists to write. `/rk … note "…"` asks for one
explicitly. It creates, and does nothing else: a title the task's notes already carry is refused
rather than overwritten, and the note is `FULL` with kind `notes` until a person changes it.

`rekall_inventory` replaces a project's dependency list whole, taking a `project:` anchor and `dependencies`
(`[{ecosystem, name, version, manifest}]`); `rekall_vulnerabilities` reads the exposures of a project, or
one by its GHSA id; `rekall_assess_vulnerability` records a verdict, its reasoning and its conclusion on one exposure. See
[vulnerabilities.md](vulnerabilities.md).

`rekall_deviation` records where a session's work left the plan: the anchors, the number of the `step` (from 1, as the checklist lists them, drafts not counted) and the `body`. It writes a `task_deviation` row, one per task and step, so it never appears among the task's notes; recording again for a step rewrites that row, a step the checklist does not have is refused, and the `deviation` event tells an open console. The context carries the deviations of a task in a `<deviations>` block, in step order, in full.

`rekall_decision` records what a person settles about a task before it runs. One tool, an `action` (`ask`, `answer`, `correct`, `hold`, `remove`), the task's anchors and the decision's `key`, a lowercase slug unique on the task; each action calls one narrow method of `DecisionService` in `rekall-core`, so `rekall-mcp` never names a repository. An argument that belongs to another action is refused by name, a session records from the `terminal` or the `chat` and never as the person, and a `decision` event tells an open console. The context carries the task's decisions in a `<decisions>` block: its own records first, then one group per step, a record per line (`key: answer (was X) + dated detail`, `key: ? option | option` while open, `key: on hold: note`, `[edited by you]` for a person's).

The context of a task also carries its thread in a `<thread pending="N" running="R" applied="M">` block, oldest first. A `PENDING` or `RUNNING` entry is rendered in full with its `seq`, `kind` (`IMPLEMENTATION` when the revision is applied to the work, `PLAN` when it is applied to the steps) and the `<quoted>` text before and the `<new>` text now, plus `pass="P"` once Run revision took it into a pass, because those are what a session acts on; an `APPLIED` entry is one line with its `seq`, `kind` and the first line of its reply, because it is history. The block is left out when the thread is empty. `/rk … revise` works one pass (the `RUNNING` entries, or every `PENDING` one when none runs, `PLAN` revisions first through the replanning rules) and answers every entry with `rekall_feedback`; `/rk … replan` works the `PLAN` revisions alone; a plain run never works either.

`rekall_feedback` answers the thread under a task's description: the anchors and a list of `replies`, each a `seq` and a short `reply`. It calls `FeedbackService::reply` and nothing else: every named entry must be `PENDING` or `RUNNING`; a `seq` the thread lacks, an applied entry, a blank reply or one over 2000 characters refuses the whole call, and a `feedback` event reaches an open console after the commit. The answer lists the entries still open (`Still open: #3`), so a session sees what it did not answer. It cannot create, edit or delete a revision. When a session on the task ends, `WorkMarker` calls `FeedbackService::release_running` and the entries it took and never answered go back to `PENDING` ([terminals.md](terminals.md) says which sessions release them).

`rekall_project_section` is `rekall_note` for a project: the anchors name the project or a task of it, the section lands on that
project, and `replace` rewrites the body of the section with the same title (ignoring case) instead
of refusing. Sections live in their own table, `project_section`, not in `document`, because a note is
reached through tasks and loads into a context and a section does neither. A section is kept in a
context of the project, a titled group: the optional `context` names it by title and the project
gets it if it has none (a new section with no `context` goes in the project's first, "General" on a
project with none); a `replace` leaves the section where a person put it. Renaming, moving between
contexts and deleting are the console's, in `ProjectSectionCatalogService`, `SectionLayoutService` and
`SectionContextService` in rekall-console.

Both tools write through `SessionKnowledgeWriteService` in rekall-core, which reads the project's `review_session_writes`
in the same transaction as the write. Off, the default, the page or component is written at once and the state a rewrite
replaces is kept as a version (reason `Replaced by a session with <tool>`, the task's code as its source; a write that
changes nothing keeps none). On, nothing is written: the write is recorded as a pending change with the reason
`Written by a session with <tool>.` and the task's code as its source, and the answer says it waits. The tools keep their
rules there: a taken page title is refused without `replace`; a rewrite, of a record or of a change already waiting,
keeps the title and area; a component is matched by name, else by folder, among the project's and then among the waiting
adds, and a relative folder is resolved as above. A change already waiting on the record is refused unless `replace` is
passed (`rekall_component` takes it for this alone).

`rekall_read_knowledge` is read before proposing: the anchors name a task, with `step` optionally one step (number or exact title), or a
project, to scan it. On a project, `read_project` answers how many executed tasks are read and due and the next five due ones, oldest
first, each with the length of its sources, then the knowledge base and what waits; `/rk project:<label> harvest` repeats that until
none is due, covering each batch through `rekall_propose_knowledge`. A task is executed once it is done, has a wrapup or a claimed or
done step, and due until covered and again once its wrapup is written after the cover.
`KnowledgeSourceService::read_task` answers the task's description, every checklist step with its detail whatever its state, wrapup,
notes, decisions, deviations and logged commit subjects, each in a tag, then the project's knowledge base (pages by area with their
size, Where to find it entries with their page, component names) and every waiting change with its proposed text. With a step, the
steps, decisions, deviations and commits narrow to it and a draft is refused; the description, wrapup and notes stay whole. A project
with `knowledge_proposals` on marks its context with a `knowledge: propose` field, which the `/rk` modes read: a session ending its work
proposes what it adds and, once the task has no step left for another session, marks it read after the wrapup. How the text is written
is `.claude/rk/knowledge.md`.

`rekall_propose_knowledge` proposes changes to a project's knowledge base, which wait for a person: the anchors (a project, or a task
whose code joins the sources of every change), `changes` (each a `subject` of `page`, `entry`, `blueprint` or `component`, an
`action` of `add`, `rewrite` or `remove`, a `reason`, optional `sources` and that subject's fields), `covered` (task codes of the project
read for knowledge, with or without changes), `replace` and `restructure` (the call is a restructure: its changes share a `run_id`, which the console shows as one restructure to apply on trial, keep or revert). `KnowledgeProposalService` in rekall-core holds each change to the rules of
the real writers (title and body limits; the entry rules, credential refusal included), requires an add's target to be free and a
rewrite's or removal's to exist, and keeps the record as it is now beside the record as proposed. A component add needs its
folder, summary and description and a name and folder no component has; the blueprint is only rewritten, and an entry goes on a page that exists or that a waiting or earlier change adds. One change waits
per record: a second is refused naming it, unless `replace`, which keeps the starting record and joins the source tasks. A call is atomic
and publishes the `knowledge` event; the answer lists everything waiting.

A session restructures what a project already says through `rekall_propose_knowledge` alone: `/rk project:<label> consolidate`
(terminal mode `CONSOLIDATE`, `.claude/rk/consolidating.md`) reads every page, component and waiting change, checks them against the
repository and proposes merges, moves (a page rewrite naming only `area`), removals with their reason, entries for addresses buried in
prose and a shorter blueprint. A page names another as `[[page:Title]]`, a chip in the console like `[[task:RK-12]]`, resolved by
title, so moving a page between contexts never breaks a link and a rename or merge rewrites the links in the same proposal. The call that proposes it passes `restructure: true` and holds the whole restructure, so its changes carry one `run_id`.

A project's components are the folders of it that are parts of it, one row each in `project_component`
(`name`, `folder`, `description`, `position`; the name is unique per project ignoring case, and starts as
the folder's last segment when none is given). Unlike a section, they are context: `ContextService`
reads them with the project and `ContextRenderer.render_components` writes a `<components>` block, so the
project's own anchor and every task of it carry them once, and `ContextSizeService` counts them as their
own part. They are read-only to a session, no MCP tool writes them; the console's
`ProjectComponentCatalogService` in rekall-console lists, adds, edits, orders and deletes them.

A task's description and its step details can name a component as `[[Name]]`. The stored text never
changes: `ComponentReferences` (rekall-core, `component/`) expands each reference while the context
is rendered, from the components `ContextService` puts on the task record as `component_lookup`
(resolution only, the `<components>` block stays on the project). The name matches ignoring case and
surrounding spaces. The first reference to a component in a rendered task becomes its name, folder and
description (cut at `COMPONENT_REFERENCE_MAX`), later ones its name and folder; code spans and fenced
blocks are left as written; a name that matches no component of the task's project becomes
`[[Name]] (component not found in this project)`. `ContextSizeService` measures the expanded text.

The same scan resolves `[[connection:label]]` against the project's bindings, which `ContextService` puts
on the task record as `connection_lookup` (handed in through `ComponentReferences::with_connections`, the
reason `component` may use `connection`). The label matches ignoring case and surrounding spaces and
becomes `**label** (connection "Title", reached as its line in `<connections>` says)`, so how to reach it
is still written once; a label the project does not bind becomes `[[connection:label]] (connection not
found in this project)`. The prefix decides: a component cannot be referenced by a name starting
`connection:` or `task:`.

`[[task:label]]` names another task of the same project, resolved against `task_lookup` (the project's
tasks as `TaskReferenceView`, the reason `component` and `context` may use `task`). It becomes
`**Title** (task `task:label`)`, or `[[task:label]] (task not found in this project)`. The reference
also loads that task: `ContextService::render_task` collects the labels with `referenced_task_labels`
from the description and every checklist step's detail, and appends each named task once, in the order
first named, after the project in the record's `references`, so it renders as a nested `Task` record.
That record (`referenced_task`) carries the task's description, wrapup, notes and status, with a
`referenced` field saying it is background for the task above. Its checklist, flow, skills and commits
stay out, so its open steps are never read as the work, and its own `[[task:...]]` are expanded but not
followed: one level, no cycles. A task naming itself loads nothing more. `ContextSizeService` counts each
as a `Referenced task: Title` part.

The console draws the same syntax in read mode. `markComponentReferences`
(`rekall-ui/src/common/markdown/component-reference.ts`, registered in `common/config/markdown-editor.ts`)
turns `[[Name]]` into a chip that knows only the written name, with the backend's edge cases; markdown-it
never offers it code spans or fences. The project is not known to the global renderer, so
`AppMarkdownEditor` takes the project's `components` and `useComponentReferenceChips` settles each chip
(found with a folder and description title, missing, or plain for text with no project) after every render
and whenever the list changes. `useSelectedProjectComponents` loads the selected task's project into
`useProjectComponentsStore` and answers `null` until the list has arrived, so nothing is called broken
early. Write mode stays plain text, apart from the completion: `componentCompletion`
(`common/markdown/component-completion.ts`) is a CodeMirror completion source handed to `MdEditor` through
its `completions` prop. It matches `[[` plus what was typed, filters the project's components itself
(`filter: false`, name contains the text), skips code and fences through the syntax tree, and applies
`Name]]` through `view.dispatch`, replacing a closing `]]` already after the caret. `common/config/markdown-editor.ts`
adds `Tab` as `acceptCompletion`, which does nothing when no list is open.

Connections follow the same path. `markComponentReferences` renders a reference whose name starts with
`connection:` as a connection chip (`common/markdown/connection-reference.ts`), `AppMarkdownEditor` takes
the project's `connections` (`useSelectedProjectConnections`, `null` until the bindings have arrived) and
`useConnectionReferenceChips` settles each chip (found with kind, title and target, missing, or plain).
`connectionCompletion` is a second completion source on the same `[[` trigger: it lists the bindings after
the components, by kind (`sortedByKind`), labelled `connection:label` so typing either the prefix or the
label filters them, and applies `connection:label]]`.

Tasks follow it too, except for when the list opens: a project holds too many tasks to offer after a bare
`[[`, so `taskCompletion` (`common/markdown/task-completion.ts`) answers only once `[[task:` is typed,
filters the project's other tasks by label or title, and shows the title and status beside each.
`useSelectedProjectTasks` reads them from the console store, which already holds every task.
`markComponentReferences` renders `[[task:label]]` as a task chip (`common/markdown/task-reference.ts`),
painted in the accent colour with the title and status on hover. All three chip kinds are kept painted by
`useReferenceChips`, and all three completions write through `insertReference`.

The suggestion list is grouped into `Components`, `Connections` and `Tasks` sections (each option's
`section`), and each row starts with a glyph: `referenceCompletionIcons`
(`common/markdown/reference-completion-icon.ts`, added in `common/config/markdown-editor.ts`) merges an
`addToOptions` renderer into the editor's completion config, which draws the glyph named by the option's
`type` (`referenceCompletionType`): an outline cube for a component, an outline checkbox for a task, and
the connection's logo (`CONNECTION_KIND_PATH`, shared with `ConnectionKindIcon`) in its brand colour.
The editor's other suggestions keep CodeMirror's own icon. The card itself is styled in
`assets/markdown-editor.css`.

A note can travel by reference. It then arrives as its title, its first line and an anchor such
as `note:3f2a9c1e` (the first eight characters of its id), with `loaded="on request"`, and
`rekall_context` loads it in full by that anchor. `ContextRenderer`, which writes every context,
is shared with `ContextSizeService`, so the size the console shows for a task is the length of
what a session receives.

An anchor is `entity:value`. A value containing spaces is quoted. A bare term with no `entity:`
is looked up across both entities and accepted only when exactly one record matches; on more
than one the candidates come back and nothing is loaded. The tool does not score, weigh or
choose.

The two writes are narrower on purpose. `rekall_context` may be handed a company and will
happily return everything under it; a write cannot, because a project names forty tasks and
none of them is the answer. Anything that does not resolve to exactly one task is refused with
the form that would have worked, and an ambiguous bare label is reported rather than picked. The
`rekall_wrapup` description carries the state-not-process rule, because that description is the
only part of this system the model reads before deciding what to write; the `rekall_step`
description says the last tick is not its to make.

Responses are capped, with an explicit truncation notice rather than a silent cut.

## Two protocol eras

MCP has two revisions in play, split at `2026-07-28`. Up to `2025-11-25` a client opens with an
`initialize` handshake and the agreed revision holds for the session. From `2026-07-28` there is
no handshake and no session: every request carries its own revision, in the
`MCP-Protocol-Version` header and again in `params._meta`, along with its method in `Mcp-Method`
and, for a `tools/call`, its tool name in `Mcp-Name`.

| | Handshake era | Stateless era |
|---|---|---|
| Opens with | `initialize`, answered with the revision asked for | nothing |
| Unknown method | `-32601` on a 200 | `-32601` on a 404, so a probe can tell this from a wrong address |
| Unknown revision | — | `-32022` on a 400, listing what is supported |
| `server/discover` | answered | answered, and mandatory |
| Result envelope | a result is a result | every result carries `resultType`, and one without it is discarded |
| `tools/list` | the tools | the tools plus `ttlMs` and `cacheScope`, both required |

The last two rows are the ones that fail silently, and they fail in the same place. A `tools/list`
missing `resultType`, or missing either cache annotation, is not repaired or read leniently: it is
thrown away whole, and a client that cannot read the tool list registers no tools. The server
shows as connected, `/rk` is there, and there is nothing behind it to call. `server/discover` is
the exception that hides this, because its own schema defaults both annotations.

