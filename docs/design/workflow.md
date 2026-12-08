# Steps, flows, deployment graphs and epics

## 4.2 The steps

A task can be broken into steps, and each one is somewhere on a line: `DRAFT` while the
checklist owner is still wording it, `OPEN` once it is promoted and ready to work, `RUNNING`
while a session works on it, `CLAIMED` when that session says it is finished, `DONE` when a
person accepts the work. It exists because of a gap the other two markdown fields on a task leave
between them: the description is the brief and grows as the work is redefined, the wrapup is the
state of the implementation as prose, and neither says which parts are finished. Working that
out meant reading both and comparing them, which is slow by hand and a guess for a model. A row
with a state says it.

| Decision | Why |
|---|---|
| A table rather than checkboxes in the description | The description is one blob that Claude cannot rewrite and that carries no per-item state. A row can be ticked in one click, ordered, and rendered differently depending on where it is |
| `position`, dense from zero, maintained by `TaskStepService` | Every write that could leave a gap renumbers the list. A sparse ordering is correct right up until something reads it as an index. An `@OrderColumn` on the inverse side of the association was the alternative, and it is a column two writers can disagree about |
| `state` is an enum, not a boolean; `running_at`, `claimed_at`, `done_at` follow it in `TaskStep.markState` | The state and its moment are one fact, kept together the way the boolean and `done_at` were. Reopening a step clears all three: a reopened step has no history of being anything else. `completedAt()` is `claimed_at` first, then `done_at`, because a wrapup written right after a claim already accounts for the work and a later console tick does not change what it built |
| Capped at 20,000 characters, like a wrapup | A step whose detail runs past a screen is a task, and the model has a level for that |
| `ON DELETE CASCADE` on the task, like a wrapup | It describes one piece of one task and means nothing beside another |
| A session can write `RUNNING` and `CLAIMED`, never `DONE` | `rekall_step` moves a step as far as claimed, which is what lets a session drive its own checklist. The last tick is a person in the console saying they reviewed the work: a session claiming its own work accepted is what the `CLAIMED`/`DONE` split exists to prevent. The navigator's progress count is built on `DONE` alone, so it still means "accepted" |
| `DRAFT` is the creation default, and only the console leaves it | A new step is a line the checklist owner is still wording, not work: it is kept out of the `<steps>` block a session reads (counted only as `draft="N"` on the tag), `rekall_step` refuses to move it, and `reviewActive()` still treats a task that holds only drafts as stepless. `TaskStepService.edit` promotes `DRAFT -> OPEN` and sends an untouched `OPEN` step back; a step that has been started, claimed or done cannot return to draft, because the run behind it would be lost. `settleDraftsAtTail` keeps every draft after every non-draft in `position` order, so the numbering a session sees is the numbering the console shows. `stepCount` on `TaskResponse` counts non-draft steps; `draftStepCount` carries the rest |

A claim is accepted only after the project's checks pass (`done_check`, run by `CheckExecutionService`
through the `CheckRunner` port, see `write-safety.md`). They run before `FlowService::transition`, so a
red check changes nothing: the step stays `RUNNING`, no snapshot is read, nothing is committed and a flow
takes no route. Each run is kept in `done_check_result`, the red ones included, for the console. A step
that cannot be claimed (a draft, or one already done) runs no check: the move itself refuses it. On a
task with no steps the wrapup is the claim: the project's checks run before it is written, and a red one
refuses it whole.

The console reads the runs with `GET /api/tasks/{id}/check-results` (`CheckService::results_of_task`, each run joined to its check's label and command, the latest first). Saving a run publishes `CheckResultStreamEvent` (frame `task-check-result`, naming the task) and editing a check publishes `CheckStreamEvent` (frame `project-check`), so the open step and the project's **Done when** read again without a reload. A step shows the last run of each check; a task with no steps keeps its runs with `step_id` null, which no screen draws yet.

The rendering is asymmetric, and that is the feature. An open or running step is written into
the context with its detail, because it is the work about to be done or being done now, and its
line is tagged `(in progress)` or `(claimed, waiting for the console to accept it)` so a session
that reloads mid-run does not start it again or redo it. A finished step is written as its title
alone: it needs no doing, and spending the window on the detail of finished work is how a load
costs twice what it is worth. A draft step is left out of the block entirely, present only as
`draft="N"` on the tag and a one-line `drafts` count in the field list. The counts,
including `running` and `awaiting-review` when they are non-zero, go in the field list ahead of
the block.

**The live loop.** `TaskStepService` publishes a `StepStreamEvent` after every write, from the
console or from MCP alike, carrying the affected task's whole checklist. `TaskReviewService`
publishes a `TaskReviewEvent` when a stepless task's review line moves, and `WrapupService` a
`WrapupStreamEvent` when a wrapup is written or deleted (the latter carrying the new `WrapupView`,
or a `deleted` flag). `StepEventStream` in `rekall-http` holds each until the transaction commits
and fans it out to every open console over `GET /api/steps/stream` as Server-Sent Events under the
frame names `steps`, `task-review` and `wrapup`; `useStepStream` in the UI applies each to the
store. A session moves a step to `RUNNING` over MCP and the console animates the move without a
reload: the checklist node breathes, and the branch feeding it carries a band of light toward it.
**Run here** opens the session on the task, never on a step, and opening it moves none: the session
marks each step as it starts it. When a session that was given work ends,
`TaskStepService::release_all_running` puts every step still `RUNNING` back to `OPEN`, so a session
that dies without claiming its step does not strand it; a claimed or ticked step is left as it is.
There is one session per task: opening again while one is up is routed to it rather than spawning
another. A task with no checklist has its review line instead: the session host calls
`TaskReviewService::session_running` with `true` on open and `false` on end, so the line runs while
the session is on the task. A wrapup written from a terminal-run session (over MCP) or by an MCP
call lands in the pane with the claim it triggers rather than on the next reload.

### Wrapup versions and freshness

`WrapupService` keeps every changed text as a `wrapup_version` row in the transaction that replaces
the wrapup, with the project's `HEAD` read just before it (`GitRepositoryInspector::head`, outside
the transaction), and keeps the last 20 per task. The row is one per task still; deleting it leaves
the versions, so a deleted wrapup can be restored. `rekall_context` never carries them: an old text
would be read as a fact.

`WrapupFreshnessService::check_in` answers `Fresh`, `PossiblyStale` or `Unknown` from the newest
version's `HEAD`: `NamedPaths::in_text` takes the paths a wrapup writes between backticks (a `/`
and a known extension, or a `rekall-` prefix), and `GitLogReader::touching_since` lists the commits
after that `HEAD` that changed them, with a second to answer. Anything git cannot say is `Unknown`,
never stale. Commits logged against the task itself are left out, because a session writes its
wrapup before the claim that commits the work it describes; without that rule every wrapup would
be flagged by its own claim. `ContextService` puts the answer on the wrapup's tag and the console
reads it from `GET /api/tasks/{id}/wrapup/freshness`.

### Quick tasks

A quick task is for a change too small for the full ceremony. `POST /api/projects/{id}/quick-tasks`
takes one text: `QuickTaskService` (domain `quick` in `rekall-console`) makes a task with no steps
whose title is the text's first line (80 characters at most), whose description is the whole text and
whose label is that title as a slug, numbered when the project already uses it. It then opens a work
terminal on the task through `TerminalService`; when that terminal cannot open, the task is deleted
again, so a refused start leaves nothing behind. The request carries the terminal's `skipPermissions`,
`model` and `effort`; the response is the task and the terminal.

- The task is `quick` (migration `063-quick-task`). A project can have any number of them with a
  session on them at once; nothing refuses a second.
- A quick task keeps the wrapup and the auto-commit of any task with no steps. Only the last move
  differs: `rekall_wrapup` runs the checks, writes the wrapup (the task becomes `CLAIMED`), runs the
  auto-commit, then calls `WrapupService::accept_claim_after_commit`. Unless that commit failed,
  `TaskReviewService::accept_claim_automatically` moves the task's review line to `DONE`, stops its timer
  and sets `auto_accepted`. It does the same for any task with no steps whose project has
  `auto_approve_steps` on; the task's `status` is left as it is. A failed commit leaves it `CLAIMED` for a person; a wrapup written by hand never
  reaches this path.
- The console side is `QuickTaskBar` on the project page (`features/catalog/`): `useQuickTask` sends the
  text with the session preferences "Run here" uses, `createQuickTask` in `useTaskWrites` adds the task
  to the list and starts its timer, and the terminal store adopts the session the server opened, so the
  console never opens it a second time. `QuickTaskMark` shows `Quick` and `Auto-accepted` (with when,
  except in the navigator rows); `hideQuickTasks` in the console state leaves quick tasks out of
  `visibleTasks` and the project's task list.
- A task accepted this way can be asked for another pass like any other, by revising its description. Any later move of the review line, the
  console's accept included, clears `auto_accepted`.

### Plan adherence

`GET /api/tasks/{id}/adherence` and `GET /api/projects/{id}/adherence` answer whether the plans are
good, from data other domains already keep. `PlanAdherenceService` (domain `adherence` in
`rekall-console`) reads in one `in_read!` transaction and writes nothing. Drafts are not steps here.

- A step is accepted at the first pass when it is `DONE` with no pass in `passes_json`; it is sent back
  when it has at least one. `passes_total` counts a started step once, plus once for each time it was
  sent back, so a step sent back twice and accepted counts three.
- `firstTimeShare` is accepted at the first pass over `DONE` steps, a fraction; with no `DONE` step it is
  absent, not zero.
- `deviationSteps` holds the step number of each of the task's deviations (`task_deviation`), in step order; the text is not read.
- `visits` lists, for a task that ran as a flow, each step the flow entered with its visit count and
  `max_visits`; `budgetSpent` is true once the step admits no further visit.
- A project's view sums the same numbers over its tasks and lists the five tasks with the most steps
  sent back (`mostSentBack`), none that had none sent back. A task with no step answers zeros.
- The console shows them in `features/adherence/`: `PlanAdherencePanel` above the checklist in the
  steps pane (list view of a task that has steps) and `ProjectAdherenceCard` on the project page, both
  read through `useAdherenceStore` when they open and again when the task's steps change state or the
  project gains a task. The bar of each step draws one segment per pass from the steps the console
  already holds, so a step sent back shows as many segments as it has had passes; the text beside it
  says the same in words. The panel prints the numbers with one line on how to read them and sets no
  threshold and raises no warning.

### Decisions

A decision is a row of `task_decision` (a key unique per task, an optional step number, a state `OPEN`, `ANSWERED` or `ON_HOLD`, the answer and the one it replaced, a source `TERMINAL`, `CHAT` or `PERSON`) with its `task_decision_option`, `task_decision_line` and `task_decision_detail` rows, all deleted with the task. `DecisionService` in `rekall-core` is the one write path of a session (`rekall_decision`): `ask`, `answer`, `correct`, `hold`, `remove`, each in one transaction with a `decision` event after commit. A step number must be on the checklist (drafts not counted) and a task without steps accepts none. A hold keeps its note in the answer column, which is empty until the decision is answered. `/rk ... refine` is the mode that drives it: it only talks and records. `/rk ... discuss`, a talk the person leads, records an answer agreed there through the same tool.

The console reads `GET /api/tasks/{id}/decisions`, which answers the decisions and `sessionBlock`, the text the context carries for them rendered by the server. A person adds one with `POST /api/tasks/{id}/decisions` (`topic`, `question`, `answer`, optional `stepNumber`; answered from the start, the key made from the question), edits one with `PUT /api/decisions/{id}` (`answer`, `note`: a changed answer keeps the one it replaced, the note is added as a dated detail, an unanswered decision needs its answer) and removes one with `DELETE /api/decisions/{id}`. A decision written or edited by hand has source `PERSON`, which the context shows as `[edited by you]`. Every write publishes the `decision` frame on `GET /api/steps/stream`.

## 4.3 The flow

A checklist is an order, and some work is not: build, deploy, test, and a failed test goes to a
fix that goes back to deploy. A **route** (`step_link`) says that when one step ends with an
outcome the work moves to another step of the same task, and a task whose steps carry any route
is a **flow**. A **visit** (`step_visit`) is one entry of the flow into a step, numbered across
the task, closed with the outcome it left by. The visit left open is where the flow stands.

| Decision | Why |
|---|---|
| Routes on the steps, not a second kind of record | A flow is the checklist with its order made explicit. Every rule of 4.2 still holds per step (draft, claim, a person's tick), so a flow needs no new state line and a task can become one by drawing a single route |
| The outcome is a slug, unique per step it leaves | The session names it and the console shows it, so both read `app-error`. One outcome naming two routes would leave the session unable to say which it took. `step_link::normalise_outcome` folds what was typed the way `Slug.of` folds a label |
| A claim follows the route; a person draws it | `FlowService::transition` is the only move that routes, and it runs inside the claim's transaction: refused routing rolls the claim back. Routes are written by `StepLinkService`: the console draws them on any step, and a session can only propose them between drafts (`propose_in`, refusing a released step at either end). `rekall-mcp` reads released routes in the context and follows them, never edits one |
| A repeated claim moves nothing | A session claims a claimed step again to commit a late file (see the guard in `write-safety.md`). `FlowService::transition_in` then adds no visit and follows no route, so a finished flow stays finished and no later step is reopened. An outcome or report sent with it is refused, since it would be dropped |
| A flow is planned whole, ready to work unless asked for drafts (`draft: true`, which `/rk … plan` does not pass) | `rekall_propose_flow` hands `FlowProposalService` a `FlowPlan` (drafts in order, routes by position or to End), and `FlowPlan::check` refuses it before anything is written when a step is unreachable from the first, a loop has no way out to End, a step routes to itself, an outcome repeats on a step or a step has more than eight routes. It lands only on a task with no steps, because Start leads to the first step and unrouted steps already there would end the flow. Routes leaving a draft do not make a flow: `StepLinkService::is_flow_in`, the context and `readFlow` count released steps only, and the shelf names each draft's routes (`StepDraftRow`) for review before promotion |
| Arriving reopens finished work | A route back to a claimed or done step means another pass, so `TaskStepService::reopen_for_route_in` returns it to `OPEN`. That is the one way a session's move can undo a tick, and only along a route a person drew. A route into a draft is refused when the flow reaches it |
| One open visit per task | Entering a step leaves the current one without an outcome (`StepVisitService::enter_in`), so "where the work stands" is one row, never a guess between two. A claim on a step never started enters it first, so every pass is counted |
| A claim's report is read by the step it routes to | The step a failure sends the work to cannot be written for every failure in advance, so what was seen travels as data: `FlowService::transition` keeps the claim's `report` on the visit it closes (`text_rule`, `REPORT_MAX_CHARACTERS`, refused off a claim on a flow), and `render_arrival` writes it under the current step when the visit before it carried one. Only the current step shows it, since that is the pass that works from it |
| Visits travel on the step views | `TaskStepView` carries its routes and visits, so the `steps` frame and `/api/steps` already redraw the graph live and the console derives the trail, the counts and the current step itself (`common/flow/step-flow.ts`) |
| Start and End are not records | Start always leads to the first step on the checklist and is drawn by the console alone. End is a route whose `to_step_id` is null (`RouteTarget::End`), so it needs no step and no state: a claim by that route closes the visit and opens none, `FlowRoute::Ended` carries the outcome, and the flow reads as finished because no visit is open. A step with no routes on a flow is drawn joined to End without a stored route |
| Where a step was dragged is stored on the step | `task_step.flow_x` and `flow_y` (`PATCH /api/steps/{id}/flow-place`, `DELETE /api/tasks/{id}/flow-places`) are pure layout: nothing reads them but the canvas, and clearing them hands the steps back to dagre. `FlowPlace` refuses a place beyond 20,000 pixels |
| The flow camera moves the graph and the dotted grid together | `FlowCanvas` uses the background gesture shared with Library diagrams (`useBackgroundPan`). `useFlowCamera` keeps the view position and zoom local. Fit restores the fitted view, and moving an individual step still saves its position in graph coordinates |
| A flow runs unattended | A claim that follows a route answers with the step to start and says no review is awaited; the wrapup is asked for only when the flow ends. `.claude/commands/rk.md` carries the same rule, so a session never stops between moves to ask for a tick |
| A spent visit budget stops the flow | `StepVisitService::enter_in` is the one place a new visit is made, so it refuses one past `task_step.max_visits` (`admits_visit`). The refusal rolls back the claim that routed there: nothing moves, the session is told to stop and report. Re-entering the step the flow already stands on is not a visit. Raising the budget (`TaskStepService::limit_visits`, `VisitBudget` 1 to 99) or a reset lets it go on |
| A session ends where a step opens a new one | `task_step.starts_session` marks a step as the first of a session; the first step of a checklist opens the first whatever it says, so a checklist with none marked is one session. `TaskWorkService::read` answers `next_opens_session` (the step to work next, by the flow's open visit or else the first open one, is marked and not first) and `last_settled_at`, and `TaskWork::session_is_spent(started_at)` is the one rule: work is left, nothing runs, the next step opens a session and a claim came after this terminal started. Both consumers apply it after the settle grace: `Worker::review` for an item the run queue runs (after its usage ceiling), and `SessionRelay` for a terminal opened by hand, which leaves a task the queue is running to the queue. `TaskWork::next_session_provider` is the provider stored on the opener of the session the next step belongs to, read by `TaskWorkService::read_in` beside `next_opens_session` (empty means the provider now running). The queue worker checks the usage ceiling against that provider, with no model, when the session is spent, and updates its `Active` entry after the renewal. Either calls `TerminalHost::renew(id, next_session_provider)` (`PtyTerminalManager::renew_session` for a terminal), which closes the terminal and opens a `Work` one on the task with the same choices, or, on another provider, with that provider's account-default model and effort and the same permission stance; only a terminal that follows steps can be renewed. A session that starts the next step itself is left alone, because the rule is read again after the grace. `rekall_context` renders the boundary and `.claude/rk/stepping.md` tells the session to stop at it. Marks are set by `rekall_propose_step` / `rekall_propose_flow` (`new_session`) and by the console (`StepBindingService::begin_session`, `PATCH /api/steps/{id}/session`). `task_step.session_provider` holds the provider of the session a step opens, empty on a step that joins one; `StepBindingService::choose_session_provider` (`PATCH /api/steps/{id}/session-provider`) sets it only on an opener whose session has no running, claimed or done step, and `begin_session` keeps it coherent: a cut takes the provider of the session it was cut from, a join drops it. `TaskStepService::insert_in` stamps every step that opens a session, the first of the checklist or one added with `starts_session`, with `task.last_work_provider` (`SessionHosts` sets it every time a session opens on the task, so while a plan is written it is the planner's provider) and leaves it empty when the task has none; `FlowProposalService::lay_in` passes `starts_session` to `add_in` instead of cutting afterwards, so a replan stamps its new openers with the planner's provider and does not touch the kept steps. `rekall_context` renders the boundary as `(opens a new session, provider: Codex)` |
| Reset forgets the visits, not the states | The states are a person's review; the trail is a count. `FlowService::reset` clears one, never the other |

A claim chooses its route by one rule (`flow::choose_route`): the outcome it names; with no
outcome, the step's only route, or the end of the flow when it has none; several routes and no
outcome is refused with their names, because only the session knows what happened. An outcome on
a plain checklist, or on a move that is not a claim, is refused rather than ignored.

The context marks a flow as `flow="true"`, `current` and `moves` on `<steps>`, `(current, visit N)`
on the step, a `Routes:` line under every step (finished ones too, since a route can return to
them) and a `flow` field naming the step to work. The console draws it in `StepFlowView`: dagre
lays the steps out top to bottom in checklist order (`common/flow/flow-layout.ts`, with unseen
edges keeping the spine), walked routes solid and the rest dotted, the route the last move came
in by animated toward the lit current step, the trail of moves above it. Start and End are drawn
at both ends, a dragged step overrides its dagre place (`placeSteps` redraws only the routes that
touch it between the boxes), and `composables/useFlowDrag.ts` owns the pointer work: moving a
step, and drawing a route from a step's handle onto another step or End.

## 4.4 Deployment graphs

A flow drawn on one task is drawn again on the next release. A **deployment graph** is that flow kept
on the project instead: steps routed by outcome, each reaching one of the project's connections,
copied onto a task when the task is to be released that way.

| Decision | Why |
|---|---|
| Its own three tables, not template steps on a task | A graph belongs to the project and outlives every task it is laid on; a step row carries a task's states and visits, which a template has none of |
| Written whole, by `DeploymentGraphService` in `rekall-console` | The editor holds the graph as one draft and a route names its target by the caller's `key`, so a step needs no id before it is saved. `GraphDraft::of` resolves the keys, folds outcomes to slugs and runs `FlowPlan::check_shape`; `replace` deletes the steps (their routes cascade) and writes the draft again. It is a catalog write, so `rekall-mcp` cannot reach it |
| Shape on save, the rest on attach | `FlowPlan::check` is split: `check_shape` (size, distinct titles, routes that fit) refuses a save, while reachability and a way out of every loop only decide whether the graph can run. `StoredGraph::problem` names the first reason it cannot, the console shows it, and a graph with no routes runs as a checklist |
| A step reaches only what its project binds | The binding is what lists the connection in `<connections>`, so a step on another connection would name something the session cannot reach. A connection unbound later is kept on the step and reported, a deleted one is set null |
| Attaching copies | `GraphAttachService::attach` lays each graph step as an `OPEN` step of the task (`add_open_in`, `limit_visits_in`, `reach_connection_in`) and each route through `StepLinkService::add_in`, in one transaction, onto a task of the same project. The task then owns its flow: editing the graph changes no task already laid, and a run's states and visits stay on the task |
| The graph goes after the work | A graph releases work, so laying it in place of the checklist left the session with nothing that said to build anything. A checklist is chained by `done` and its last step leads into the graph's first; a drawn flow has its routes to the end retargeted there (`StepLinkService::retarget_in`) and its steps with no route out given `done`; a task with no steps gets `IMPLEMENTATION_TITLE` first. When the first step is finished and nothing is current, the flow is entered at the first unfinished step, since a flow begins at its first. Refused while drafts wait (no route would reach them) and on a title the task already has, which is what refuses a graph laid twice |
| The release graph is laid when the console runs the task | A project marks at most one graph `release_default` (`DeploymentGraphService::choose_release`, which clears the others). `GraphAttachService::release_on_run` lays it as `attach` would, unless the task already carries `graph_laid_at` (set by every lay, by hand or not, so a task is laid once) or `release_skipped`. The console calls it from **Run here** and the open-in-terminal button before the session starts (`useReleaseOnRun`), and a refusal is told without stopping the run. A session started outside the console never lays it: the graph is a catalog write, which `rekall-mcp` cannot reach, so laying stays a console act |
| A step's place is saved with the graph | The editor's canvas is the task flow's (`layoutFlow`, `placeSteps`, `useFlowDrag`), so a dragged step keeps its place and the routes touching it are redrawn between the boxes. The place travels in the whole-graph write as `flowX`/`flowY`, both or neither, within `FlowPlace`'s reach, and **Tidy layout** clears them all in the next write. It stays on the graph: attaching lays the task's steps out afresh |
| The step names its connection in the context | `ContextService` resolves each step's `connection_id` to a `StepConnectionView` (label, still bound or not), and the renderer writes a `Connection:` line under every step it renders with its detail. How to reach it stays in `<connections>`, so the credential rule is written once |

## 4.5 Epics

A feature often outgrows the task planned for it, and its tasks multiply. An **epic** is the task
they share: `kind = EPIC`, a description and notes that hold the concept, and the tasks of its
project whose `epic_id` names it.

| Decision | Why |
|---|---|
| A kind of task, not a table of its own | An epic needs exactly what a task has (label, anchor, status, description, notes) and none of a second record's plumbing. `epic_id` points at a `task` row, so the anchor grammar, the note links and the console's selection all serve it unchanged |
| One level, one project | `task::Model::require_joinable` refuses an epic under an epic, a task as its own epic, a plain task as an epic and an epic of another project. Two levels would make "what does this task inherit" a walk, and a cross-project epic would hand one project's notes to another's sessions |
| An epic is never worked | It is a container for a description. `task::Model::require_workable` is the one rule, checked where work starts: `TaskStepService::insert_in` (no step, so no checklist and no flow: the console, `rekall_propose_step` and `rekall_propose_flow` are all stopped there), `GraphAttachService::lay_in` (no deployment graph, attached or released on run), `TerminalLaunchService::resolve` (no terminal) and `RunQueueService::add` (no queued run). The console hides the steps pane, the terminal pane, the run and Claude Code launch buttons and leaves epics out of the queue picker |
| A dependency is a pair of tasks, not an epic field | `task_dependency` (migration 064): `task_id` waits for `depends_on_task_id`, both cascade with their task, unique per pair. `TaskDependencyService` (`rekall-console`, domain `dependency`) is the only writer and refuses a task on itself, another project, an epic on either side (`require_workable`) and a cycle (`dependency::closes_a_cycle`, a pure walk over the project's pairs; the flow plan check is about routes between steps and is not reusable); a duplicate is a 409 |
| Parallel runs are places, not a second queue | `run_queue.parallel_sessions` (migration 065, 1 to 4, default 1) is how many sessions `RunQueueWorker` may hold in `active`. `advance` fills the free places from `next_turn`, which already leaves out any task with an unaccepted dependency, so two dependent tasks are never ready together. With every place taken, or nothing ready while sessions run, it waits; the queue goes `Idle` (finished, or blocked with reasons) only when no session is left. A ceiling that is not clear stops new launches and holds the queue only when no session is left; a pause at a step boundary closes that one session. With one place the worker does what it did before |
| Each parallel task works in a worktree | From two places on, `launch` calls `TaskWorktreeService::ensure(task)` before the terminal opens. `task.worktree_folder` (migration 066) names it, and `task::Model::work_folder(project)` (the worktree, else `repo_folder`) is what `TerminalLaunchService`, `AutoCommitService`, `CommitReferenceService`, `CheckExecutionService` and the wrapup freshness and version reads use. The guard hook and the token scan also know the folder. A worktree belongs to one task (`task::Model::own_worktree`), so there `AutoCommitService` commits every pending file and `StepSnapshotService` keeps no snapshot; the snapshot filter is the shared project folder's. The branch is reused when it exists, so a task whose clean worktree was reclaimed comes back with its commits. A refusal parks the item (`Could not make a worktree: …`) for the rest of the run; if only parked items remain, the queue stops with their reasons |
| Review reads the branch and never changes it | `WorktreeHost::review_branch` is read-only git: `rev-list --count HEAD..branch`, `diff --name-only HEAD...branch`, `merge-tree --write-tree HEAD branch` (exit 0 clean, 1 conflict, anything else unknown; it needs git 2.38). `TaskBranchService` (console) turns it into `TaskBranchView`, for a branch that waits for acceptance; the only merge Rekall runs is the one on acceptance below, and nothing runs `branch -D`; the only `push` is the one of the pull request flow below. The panel follows the branch, not the worktree, so it stays after the folder is removed |
| Acceptance merges the branch, then removes a clean worktree | `WorktreeCleaner` (infra) listens to every committed step and review move; when `TaskWorkService` says the task is `Accepted` it calls `TaskWorktreeService::merge_accepted`, and only a `Merged`, `AlreadyMerged` or `NothingToMerge` answer goes on to `release`. `merge_accepted` reads `review_branch` and leaves the branch alone (`KeptWithChanges`, naming the files, which the cleaner logs once per list) when its worktree has uncommitted files; otherwise `WorktreeHost::merge_branch` runs `git merge --no-edit` in the project folder, on whatever branch is checked out there, and runs `git merge --abort` if git fails, so a refused merge leaves the project as it was. A branch `merge-tree` says conflicts is `Merge::Conflicts`: the cleaner opens a `TerminalMode::Merge` session on the task (it works in the task's worktree, where the project's branch is merged in and the conflicts resolved, so the project folder is never left mid-merge; the mode file is `.claude/rk/merging.md`) and keeps it in a per-task `Resolution` map. Every tick (`MERGE_SESSION_CHECK`, 5 s) it repeats `merge_accepted` for those tasks; a `Merged` closes the session and releases the worktree, and a session that ended with the branch still conflicting becomes `Abandoned` and is not opened again until the task stops being accepted. A refused or unfinished branch keeps its worktree and logs why. A merge held back by uncommitted files sets `task.merge_awaits_clean_worktree` (migration 100, both flows), and any other answer clears it; `TaskPullRequestService::retry_candidates` lists an accepted task that carries it whatever its status, so the tick merges it once the worktree is clean, also after a restart. `release` removes the folder only when `status` shows no unsaved changes and clears `task.worktree_folder`. The branch stays. Nothing else removes a worktree: the panel has no merge, copy or remove action |
| A project with the pull request flow on brings the branch in through the host | `project.pull_request_flow` (off by default; `PullRequestFlowService` refuses it without a folder, a main branch or a folder on a branch, and a GitHub or GitLab task manager, and keeps the task manager from becoming Jira or unbound while it is on). `WorktreeCleaner` calls `TaskPullRequestService::open_if_claimed` on every step and review move: once every step is claimed or done it runs `WorktreeHost::push_branch` (`git push --set-upstream origin`, `rekall/` branches only; a rejection is `PushOutcome::Refused`, a value) and, when `task_pull_request` holds no number, `PullRequestHost::open` (idempotent per head) from the branch into the main branch, with the task's description, `Closes #<issue>` and the commits by step as its body. A re-claimed task is pushed again and keeps its request; an accepted task is pushed this way only while it has none. A failure is kept as `task_pull_request.failure` and tried again at the next claim. On acceptance `TaskPullRequestService::merge_accepted` runs first and answers a `PullRequestLanding`: `NotInFlow` falls through to the local merge above; `KeptWithChanges` means the worktree has uncommitted files: they are named in the failure and no request reaches the host. A clean branch with commits `origin` lacks (`WorktreeHost::origin_lacks_commits`, read from the remote-tracking ref, so a branch the host moved ahead is not pushed) is pushed first, and a refused push is `Refused`. `Merged` is `PullRequestHost::merge` with a merge commit (GitHub `merge_method: merge`, GitLab `squash: false`), then `close_issue` for a task with an issue key, then `release`; on HTTP 422 from a close request, `GithubPullRequestHost` reads back the issue and reports success if it is closed; `Conflicting` opens a `TerminalMode::MergePullRequest` session; `Refused` keeps the reason on the task and the worktree, and a task set to done is not retried; a network error or a 5xx is an `Err`, kept as the reason and tried again at the task's next move, or on the tick while the task is not done or still carries the waiting flag. A conflict session merges `origin/<main branch>` into the task branch in its worktree, resolves, runs the checks, commits and pushes, never force-pushes and never merges through the API (mode file `.claude/rk/merging.md`); the cleaner's five-second tick repeats the merge, and a session that ends with the request still conflicting is `Abandoned` as for a local conflict. GitHub reads `mergeable` and `mergeable_state` (`dirty` is a conflict); GitLab reads `merge_status` and reads again, up to five times a second apart, while it is `checking` |
| Restart reconciles worktrees | `TaskWorktreeService::reconcile` runs when the worker starts: a task whose folder is gone forgets it, and for each project the worktrees on `rekall/` branches that no task names go through `OrphanReclaimService` (clean ones removed, dirty ones left and logged). Running items go back to waiting as before; a task keeps its worktree after its session ends until it is accepted |
| The queue skips what waits | `RunQueueService::next_turn` returns `Ready` for the first `QUEUED` item with no unmet dependency, `Blocked` when items wait and none may start, `Empty` otherwise. A dependency is met when `TaskWorkService::read_in` says `Remaining::Accepted` or the task's status is `DONE`; claimed is not enough. `Blocked` makes the worker call `stop_blocked`, which writes `Waiting for …` on each waiting item and returns the queue to `IDLE`, so it never stays armed in silence. Each item view carries `waitingFor` (anchor, title, whether that task is itself queued), which is what the console warns on |
| Its kind and project are kept while tasks belong to it | `TaskService` refuses turning an epic with tasks back into a task, or moving it to another project, as a 409: either would leave tasks pointing at a plain task or across projects. `TaskService::update` still refuses a task with steps as an epic; the way to make one is the conversion below |
| A task becomes an epic through a conversion that turns its steps into tasks and deletes what an epic cannot hold | `TaskEpicConversionService` (`rekall-console`, domain `catalog`): `preview` counts, in a read transaction, the steps (`stepsDone` approved, `stepsClaimed` handed in), the routes between them, the wrapup, the logged commits (`commits` in all, `stepCommits` of them on a step), the deviations, the dependencies on either side, the skills, the pull request link and the epic the task leaves. `convert` runs in one write transaction: it stops a running timer, sets `kind = EPIC` and `epic_id = NULL`, clears the review line, the laid graph, the worktree folder and `quick`, then creates one plain task of the same project under the epic for every step, in position order, through `TaskService::create_local_in` (the regular numbering and validation, and no `TaskCreatedEvent`, so no issue reaches the task manager). A child takes the step's title and Markdown detail, and is `DONE` when `TaskStepState::complete` (claimed or approved) and `IN_PROGRESS` otherwise. Each commit reference logged on a step moves in place to that child through `repo::commit_reference::move_to_task`, which clears its step and keeps everything else. Then the steps, their routes, the wrapup, the references logged on the task itself, the deviations, the dependencies, the skills and the pull request link are deleted. Title, code, status, description, notes, tag, issue link, time and revisions stay on the epic. A failed write rolls all of it back. A task on the run queue is a 409 (queue positions are dense, and an epic is never queued), and so is an epic. `GET` and `POST /api/tasks/{id}/epic-conversion` answer the preview and the converted task; no MCP tool converts one |
| Deleting it frees its tasks | `ON DELETE SET NULL` on `epic_id`: the tasks are the work and outlive the container |
| Inherited in the context, not copied | `ContextService::render_task` adds an `epic` field to a task that belongs to one and appends the epic as a reference (`inherited_epic`) with its description and notes in full and its other tasks as anchors, without its skills, commits or wrapup. An epic loaded by its own anchor renders as `## Epic:`, with a `kind` field counting its tasks. Nothing is written into the child, so editing the epic reaches every task at once |

In the console an epic is selected like a task and opens on `EpicPane`, which takes the
description pane's place for it: the description as the main column (`EpicDescription`, written with
the same autosave as a task's, `useDescriptionDraft`, in the page width the person chose) and beside it a
384px column with the tasks' progress and the tasks, oldest first by the number in their code, each with its
status pill and how far its steps are (filed, created or taken out through `setTaskEpic` on the ordinary
task update). A task's page offers **Convert to epic** (`ConvertToEpicDialog`), which reads the preview and names what stays, the tasks the steps become (claimed and approved ones Done, the rest In progress, with the commits logged on them) and what is deleted (routes and commits logged on the task itself, among others) before it converts. The dossier shows one
`EpicDossierCard` in place of the description and steps cards. The navigator keeps epics on an `epics`
`NavigatorFilingDrawer` ahead of the status groups (`NavigatorEpicRow`, from `partitionTasks`), closed
until opened by hand or by selecting an epic (`useNavigatorShelves`), each with the status mix of its tasks;
a task in an epic wears an `EpicChip` beside its anchor, on a row whose third line carries what the
task holds, and its dossier opens with an `EpicMembershipCard` that selects the epic.

