# Wrapups, steps, flows, commits and review

## Wrapup

A task has at most one wrapup: what its implementation currently is, not a changelog. A session writes it fresh every time from the code, keeping only what is still true and needed to start work. The kind of information picks the form: an opening sentence on what the task delivers, a table for the pieces of the implementation, a bullet per rule, a table for results of checks, a numbered list for a flow, open points last. It names code by the code's own names (class, file, endpoint, table) and does not transcribe field lists or signatures. It aims at about 300 words; past 600 the tool's answer asks for a shorter rewrite, though the write still lands. It is capped at 20,000 characters, against 100,000 for a note.

A quoted term after `wrapup` is a directive on what to write. It can narrow the subject, dictate the wording, or set the language or length.

```
/rk task:VG-12 wrapup "export module only"
```

The description pane and the steps pane both carry a **Generate the wrapup every session** toggle under the header, so it is set from whichever surface the work is driven from. Turning it on reveals an optional directive field. Set once on the task, the toggle stands in for the quoted term: the context load then tells the session a wrapup is expected every time without being asked, and the words it should follow. Turning the toggle off drops the directive with it.

A wrapup written after a step finishes folds that step's work into the same description. The console counts steps ticked and notes added since the wrapup was last written. You can edit the wrapup in the console; the next `/rk … wrapup` replaces it and the tool reports when it overwrites a hand edit. The text it replaces is kept: the **Versions** panel on the wrapup lists the last 20 texts of the task with their author, date, size and the commit the project was at, opens one whole and restores it as a new wrapup written by hand (`GET /api/tasks/{id}/wrapup/versions`, `.../versions/{versionId}`). Deleting the wrapup leaves its versions. A session never reads them: `rekall_context` carries the current text only.

**Possibly stale.** A wrapup describes the code as it was. When the files or `rekall-…` folders it names between backticks have changed in commits made after it was written, the wrapup pane shows a **Possibly stale** label with the files and the commits, and `rekall_context` puts the same line on the wrapup's tag (`freshness="possibly stale: … changed in 3 commits since it was written"`), so a session knows to read the code again. It is a guess from the paths written in backticks (a path written plainly is not seen), it needs the project's folder to be a repository and a wrapup written since versions are kept, and it says nothing when git cannot tell (no repository, an unknown commit, more than 20 paths, no answer within a second). Commits logged against the task itself do not count: its wrapup is written before the claim that commits its work. Rewriting the wrapup clears the label. `GET /api/tasks/{id}/wrapup/freshness` answers `fresh`, `possiblyStale` (with `changedPaths` and `commits`) or `unknown`. The description keeps no earlier versions: a write replaces the text outright.

### Knowledge proposed with the wrapup

A task's steps and wrapup stay with the task, so on a project that proposes knowledge (the default) the session that ends its work also proposes what a developer will need again: a page, a Where to find it entry such as a dashboard's address, or the removal of something obsolete. It reads what the knowledge base already says first, proposes before the wrapup and marks the task read once nothing is left for another session. Nothing changes until you accept it: the proposals wait on the project's **Waiting changes**, counted on its Knowledge tab, in the top bar and under the claims on **Review** ([Knowledge changes](projects.md#knowledge-changes)). `/rk task:VG-12 enrich` asks for it on any task, `/rk task:VG-12 step:3 enrich` for one step; neither writes a wrapup or moves a step. **Add to knowledge**, on a task page and on a step's panel, opens that session in the console (or types it into the session already live on the task), a finished task included; it needs only the project's folder. A project switches the proposals of finishing sessions off with **Propose knowledge when a session finishes** in **Settings > Knowledge** (`knowledgeProposals`); asking by hand still works.

### Notes written by a session

A session can keep what it produced as a note on the task, rather than in the wrapup. Ask for it with a quoted term after `note`, saying what the note has to hold:

```
/rk task:VG-12 note "the export formats we settled on"
```

The session writes the note and calls `rekall_note`, which creates it on that task, in full, with kind `notes`. It then travels with the task's context and shows up in the console without a reload. A step or a description that asks for its output to be kept as a note, or a task whose whole point is to write one, gets the same without the `note` term. A title the task's notes already carry is refused, unless the session passes `replace`: then that note's body is rewritten in place, its title and place on the task kept, so a runbook or a table of results stays one current note instead of piling up versions. The old body is not kept anywhere. Deleting a note stays in the console. Writing a note does not claim the task or a step.

## Steps

A step sits on a line: **draft** while you are still wording it, **open** once you promote it and it is ready to work, **running** while a session works it, **claimed** when the session reports it finished, **done** when you accept it. Each step is a title and two optional markdown texts with two readers. The **guide** explains the step to you: the scenario, how and why it is cut this way, and what to check before accepting it. The **detail** instructs the session that works it: the files, the contracts and refusals, the tests and how to tell it is done. The pane opens on the first step whose work is not finished, and a **For you** | **For session** switch above the text picks which one you read and edit. A step with a guide opens on **For you**; one without, or one sent back that waits for your feedback, opens on **For session**. While no developer profile is saved, **For you** links to **Settings > Developer profile**.

A new step is created as a draft and sits on a staging shelf below the checklist, off the rail. Selecting a draft opens it in the pane beside the list, in the frame a step is decided in: its title and detail, then its skills, whether it opens a new session or joins the one above, its checks and, for a draft from a proposed flow, its routes. **Promote** moves it onto the list, from the row or from the pane, and waits until the draft has a detail; an open step not yet started can go back with **Return to draft** in its **⋯** menu, and Undo in the toast that follows puts it back in its place. A draft is not work: it stays out of the checklist a session reads, `rekall_step` will not move it, and the navigator's step count ignores it. A task that holds only drafts is still treated as having no checklist.

A session drives its own checklist over `/rk`:

```
/rk task:VG-12 step:3 start   # step 3 -> running
/rk task:VG-12 step:3 done    # step 3 -> claimed
/rk task:VG-14 step:3 done outcome:app-error   # on a flow, follow that route (see Flows)
```

The console holds one `text/event-stream` connection (`GET /api/steps/stream`) carrying seven frames: `steps` for a checklist, `task-review` for a stepless task's review line, `wrapup` for a wrapup write or delete, `commit-reference` for a commit logged against a task or step, `run-queue` for the run queue (each item carries its task's steps and where each stands: open, running, claimed, done, or not needed for the steps a finished flow never entered), `note` for a note a session wrote or rewrote, and `feedback` for a change to a task's thread (a reply from a session, a revision opened by a description save). A step moved from an in-app terminal, a box ticked in another window, a wrapup or a note written over MCP, or a commit logged by a session all land without a reload.

Claude receives an open or running step with its detail, never its guide, tagged `(in progress)` or `(claimed, …)`. A finished step arrives as its title alone. A draft step is not sent at all, only counted as `draft="N"` on the `<steps>` tag. A step ticked without a following wrapup is marked `(finished since the wrapup was written)` and handed back with its detail until the next wrapup folds it in.

With steps on a task, the open steps are the work and the description becomes the constraints the steps are built against. Anything the description asks for that no open step covers is not built; `/rk` flags it and asks for the step.

Only you set a step to **done**. `rekall_step` stops at `claimed`. The navigator's progress count is built on `done`.

The mark in front of each navigator row says where an in-progress task's work stands. A hollow amber ring around a small light means nothing is handed in yet, and a green arc on that ring is the share of the checklist already accepted. An orbiting comet means a session or a timer is on the task now; it is the only mark that moves. When the timer runs, no session is at work and a claim is waiting for you, the comet keeps orbiting but an amber check replaces the light at its centre: something is running, and it needs your review to go on. A session still working a step keeps the plain comet, whatever it already claimed. An amber check in an open ring means work is claimed and waiting for your review. A filled green seal means every piece of work is accepted and the task is ready to move to Done. Tasks in any other status keep a plain dot in their status colour. Hover the mark to see its meaning in words. The selected row scrolls to the middle of the list when it is out of sight, and a gold comet circles its edge, brightest at the head and fading along its tail, so it is easy to find; with reduced motion set the comet is hidden.

### Flows

A checklist runs top to bottom. When the work branches or loops (build, deploy, test; a failed test goes to a fix that goes back to deploy), give the steps **routes**: each says that when one step ends with an outcome, the work moves to another. A task whose steps carry at least one route is a **flow**.

Switch the Steps pane to **Flow** in its header; a task with routes opens on it. The graph draws every step laid out by dagre, top to bottom in checklist order, and every route labelled with its outcome. A route the work has taken is solid, one not yet taken is dotted, and the route the last move came in by carries a light toward the step the work stands on, which is lit and tagged **here**. Each step shows how many times the work entered it (`×3`). **Start** always leads to the first step; **End** is where the work finishes, and it lights when it gets there. Point a route at End (pick *End of the flow* as its target) and a claim by that outcome finishes the flow, leaving no step current. A step with no routes on a flow is drawn joined to End too.

Steps **drag** on the graph: press a step and move it, and the place is kept (**Alt** with an arrow nudges the selected step from the keyboard). **Tidy layout**, shown once a step has been moved, hands every step back to the automatic layout. To add a route without the form, drag from the handle under a step onto another step or onto End; the route form opens with that target filled in and asks for the outcome. The strip above the graph is the trail: every move in order with its number and the outcome it left by, the open one last; an outcome left with a report is underlined and shows it on hover. Pick a step on the graph or the trail to open it beside the graph: its routes out, edited in place (an outcome renamed on blur, a target picked from the list, **Add**, the cross to remove), the routes that lead into it, every visit with how it left, and its **visit budget**: how many times the flow may enter it (1 to 99, empty for no limit). The node shows the count against it (`×2/3`), in red once it is spent. **Detail** opens it on the list to write its detail. **Reset moves** forgets the trail and the counts; the steps keep their states and routes.

Drag the dotted background to move the whole flow at the current zoom. Click the background to close the selected step’s inspector. **Fit** recenters the graph and fits it to the canvas.

A session works a flow over the same `/rk` lines, adding what happened when it claims:

```
/rk task:VG-14 step:3 done outcome:app-error   # step 3 -> claimed, the work -> the app-error route
```

`rekall_step` with `claimed` and an `outcome` closes the visit on that step, follows the route that outcome names, opens the step it leads to (again, if it was finished) and makes it current; the answer names it and the line that starts it. A flow runs unattended: that answer tells the session to start the next step at once and to write the wrapup only when the flow is finished, and `/rk` says the same, so no step waits for a tick between moves. A move into a step whose visit budget is spent is refused and rolls the claim back: the flow stops where it stands, the session reports what keeps sending the work back, and you raise the budget or **Reset moves** to let it go on. A step with one route needs no outcome, a step with no routes ends the flow, a route to End ends it with its outcome, and an outcome that names no route is refused with the routes there are. A claim can carry a `report` (markdown, up to 4,000 characters) of what the session saw: it is kept on the visit the claim closes, and the step the flow goes to shows it in its context in an `<arrived-from>` block naming the step and outcome it came from, so a fix works from what failed rather than from a session's memory. A report off a claim on a flow is refused. Starting another step leaves the current one without an outcome. Claiming a step that is already claimed [commits what changed](#commit-on-claim) and moves nothing: no visit, no route, and an outcome or report sent with it is refused. An outcome is a slug, so `App error` is stored and matched as `app-error`; one outcome names one route per step, a route never leads back to its own step, and a step holds at most eight. The context marks a flow with `flow="true"`, the current step and the move count on `<steps>`, `(current, visit N)` on that step (`visit N of M` with a budget, and `(entered N of at most M times)` on the others), and a `Routes:` line under every step, finished ones included. A person writes routes from the console (a session can only propose them between drafts, see [Planning](#planning)): `POST /api/steps/{id}/links`, `PATCH` and `DELETE /api/step-links/{id}`, each answering the task's whole checklist; `POST` and `PATCH` take `endsFlow: true` in place of `toStepId` for a route to End. `PATCH /api/steps/{id}/max-visits` (`maxVisits`, 1 to 99; null lifts it) sets the budget. `PATCH /api/steps/{id}/flow-place` (`x`, `y`; both null clears it) keeps where a step was dragged and `DELETE /api/tasks/{id}/flow-places` clears them all. `DELETE /api/tasks/{id}/visits` is the reset. Both travel on the step views, so the `steps` frame redraws the graph live.

### Deployment graphs

A project keeps **deployment graphs**: the route its work takes from a commit to a running application, written once and run on any task. Each is a flow kept on the project instead of on a task: steps routed by outcome, each reaching one of the project's connections. They are listed on the project page's **Deployment graphs** tab, beside the one open. A project without one shows a single invitation in the empty canvas, with **Set up a deployment graph**; the plus beside the list starts one too.

**Set it up** (or the **+**) offers two starts. The **full release loop** is Push commit, Pipeline build, Deploy, Check and Fix, each with its instructions written, the first four on the project's first connection of its kind (GitLab for the first two, Kubernetes for the others). Push only pushes what the work already committed. A failed build or deploy and an unhealthy check go to Fix, which repairs the cause in the repository and goes back to the push (`fixed`), or ends the flow for you to decide when the repository cannot fix it (`blocked`); Fix may be entered three times. A **blank graph** is one step to draw from. Either opens in the editor: the graph on a canvas, Start to End with every route labelled by its outcome and the routes that loop back drawn dashed in amber, and beside it the picked step: its title, the connection it reaches (only the project's bindings are offered, a missing credential flagged), what the session does there, its routes out and its visit budget. **Add** inserts a preset step after the picked one, routed from it by `done` when it routed nowhere. A step drags to where you want it (**Alt** with an arrow nudges the picked one from the keyboard), its routes redrawn to follow it, and the place is saved with the graph; a step never dragged is laid out automatically, and **Tidy layout**, shown once a step has been moved, hands every step back to it. Dragging from a step's handle onto another step or End adds a route with a free outcome, focused to be named. Every edit is saved on its own a moment later. A refused one stays on screen with the reason. A graph the flow rules would refuse (a step never reached, a loop with no way out) is still saved and says why it **can't run yet**; one with no routes runs as a checklist.

A task lists its project's graphs above its empty checklist, or below its checklist while no step of it reaches a connection and no draft waits. **Use this graph** lays one after the task's own work: each graph step becomes an open step of the task with its detail, its visit budget and its connection, and each route a route between them. A plain checklist is chained in its order by `done` routes and its last step leads into the graph's first; a flow you drew has every route that ended it, and every step with no route out, lead there instead. A task with only its description gets an **Implement the task** step first, whose detail makes the description its brief. When the checklist's first step is already finished, the flow stands on the first unfinished one, so a task worked as a checklist is released from the push. The task is then a flow a session starts at once.

A project can make one graph its **release graph** with **Lay on every task the console runs** in the graph's editor; ticking it on another graph moves the choice there. Then **Run here** and the open-in-terminal button lay it on the task, as **Use this graph** would, before the session starts, and say so. A task is laid once, by hand or this way, so running it again lays nothing. Above its checklist the task says the graph will be laid when it runs, and **Don't release this task** leaves it unreleased (**Release it when run** undoes that). A graph that cannot be laid (drafts still waiting, a graph that cannot run) is reported and the session starts without it. A session started outside the console never lays it: laying a graph is a console act. `PUT /api/projects/{id}/release-graph` (`graphId`, null for none) chooses it and answers the project's graphs, with `releaseDefault` on each; `POST /api/tasks/{id}/release` lays it when it should and answers `laid` (the graph's title, or null) and the task's checklist; `PUT /api/tasks/{id}/release-skipped` (`skipped`) answers the task, which carries `graphLaidAt` and `releaseSkipped`. The task keeps its copy: editing the graph later changes no task it was laid on. In the session's context each such step names its connection (``Connection: `prod`, reached as its line in `<connections>` says.``), or, when the project no longer binds it, says to report it rather than reach the system another way; the flow canvas shows it on the step. `GET` and `POST /api/projects/{id}/graphs`, `PUT` and `DELETE /api/graphs/{id}` write a graph whole: `title`, `description` and `steps`, each with a `key` its routes name in `toKey` (none for the end of the flow), `connectionId`, `maxVisits` and its canvas place in `flowX` and `flowY` (both or neither); the answer carries `problem` while the graph cannot run. `POST /api/tasks/{id}/graph` (`graphId`) lays it on the task and answers its checklist: refused with 409 while the task has drafts or a step under one of the graph's titles (which is also how a graph laid twice is refused), and with 400 for another project's graph or one that cannot run. No MCP tool writes a graph.

### Developer profile

**Settings > Developer profile** says who reads what sessions write for you: **Role and background**, what you are **Familiar with**, what to **Explain more closely**, and **How to explain to you** (diagrams or prose, a review checklist, how long). Every context opens with it as a `<developer>` block once you save it (`GET`/`PUT /api/developer-profile`). Sessions pitch to it every text written for you: a step's guide, notes, the question of a decision, deviations, the wrapup and diagrams. What you are familiar with is used without being explained, and what you are learning is unpacked where a text meets it. The profile only adjusts depth: every text a session writes reads well for a person first, profile or not, and a step's detail carries the same instructions whoever reviews it. Without a profile, sessions write for an experienced engineer who has never worked in this repository.

### Planning

`/rk task:VG-12 plan` has a session turn the task into a checklist, ready to work; you can review it in the console. It reads the description, the wrapup, the finished steps, your developer profile, the project's pages and components the task touches, the task's decisions and the code, then calls `rekall_propose_step` once per step, in order: a title saying what the step delivers, a guide written for you and a detail written for the session, as **Steps** above describes. A step that depends on a decision still open says so, and the plan names what it assumed: in `solution-overview.md` under **Assumptions and open questions**, or in the session's closing lines. Plan does not pass `draft`, so every proposal lands open and ready to work, promoted on its own, and the session builds nothing. A session passes `draft: true` only when you ask for drafts to review: the step then waits on the staging shelf until you promote it. A title the task already has is refused, so a second `plan` adds only what the first one missed; a task holds at most 20 drafts.

When a picture says more than words, the session draws the solution before it cuts the steps. A note on the task, `solution-overview.md`, holds the diagrams of the whole (sequence, ER, class or state, whichever the solution is) when the plan crosses layers or runs past a handful of steps, and each step's guide carries a fenced `mermaid` block of its own piece, drawn among the parts around it, so a step late in a long plan is as clear as the first. The detail carries the block too only when the session has to build that exact shape. A diagram already in the description or a note is the starting point, corrected, not a second one beside it. Small changes get none. The console draws the blocks in both texts of a step and in notes.

A diagram or a design in a step is the plan, not a contract. A session that finds a better solution while building may build it, for a reason it can state, and records the difference with `rekall_deviation` on the task, for the step: what was planned, what was built, why, the diagram as built and the later steps it changes. A deviation is not a note. It is kept apart from the task's notes, listed in the task's dossier as one link per step (Deviations), opened in its own pane with the previous and next deviation one key away (`[` and `]`), and linked from the step it concerns on the checklist. A session does not rewrite a step's detail to absorb a departure, so the deviation carries it; the wrapup describes the system as built and only says a deviation exists.

When a step's outcome decides what comes next (tests that can fail, a deploy that can break, a review that can reject), the session plans a flow instead: one `rekall_propose_flow` call with every step in order and its routes, each `{outcome, to}` naming another step of the plan by number or `end`, and an optional `max_visits` per step. Type `/rk … plan flow` to ask for a flow outright. The plan is checked whole before anything lands: every step reachable from the first, no loop without a way out to End, no step routing to itself, one route per outcome and at most eight per step, no title twice. A refusal names what to change and leaves the checklist empty. A flow is proposed onto a task with no steps, drafts included, or one whose steps are all claimed or done: those stay as history and the flow begins at the first new step. A route's `to` counts the whole checklist as the console lists it, so after four finished steps the first new step is step 5; a route to a step that stays is refused. The steps land open, so the task is a flow at once and a session follows its routes. When drafts were asked for, each shows its routes in its pane (`app-error → Fix the application`) and a count on its row; the task is not a flow, and no session follows those routes, until you promote them.

`/rk task:VG-12 replan` is the same for a task that already has steps. The session reads what is there, decides again between a checklist and a flow, and calls `rekall_replan` once: it deletes every draft and every open step and lays the new plan in their place, in one transaction, and a plan it refuses deletes nothing. Steps that are running, claimed or done stay, because they carry a run, work waiting for review or work you accepted; the new steps follow them, as a checklist or as a flow that begins at the first new step: its routes are numbered over the whole checklist, a route into a step that stays is refused, and a step still running refuses a flow until it is claimed. The stays need no route into the new steps, and the console shows the first new step as current once they are finished. `/rk task:VG-12 replan "also cover the csv export"` carries a message: what you noticed the plan missed. The session reads it as the new requirement, changes the draft and open steps it touches, keeps the others and adds what it needs. A single draft or open step can be dropped with `rekall_delete_step`; the same rule applies.

**Replan** is in the menu behind the arrow of **Run here**, on the description and on the checklist, whenever the task has a draft or an open step. It asks first, because the session deletes those steps: the dialog says how many go and that running, claimed and done steps stay, and has an optional **What did the plan miss?** field for the message. Confirming types `/rk … replan` (with the message quoted, when there is one) into the session running on the task, or opens one that starts on it, and the new plan lands open and ready to work.

**Plan here** is in the menu behind the arrow of **Run here**. Rekall sends the planning request to the task's live session. With no live session, Rekall opens one in the project's folder, with the provider selected in the top bar. The new steps land on the checklist for you to review, reword and run. **Plan a flow** appears while the task has no steps or drafts. The empty checklist also has command chips for planning a checklist or flow in an external session.

**Discuss** is in the same menu, whatever steps the task has: it reuses the task’s live session or opens a new one with the provider selected in the top bar and shows it alongside the task. It is a talk you lead because you want to clarify something. The session loads the task, its draft and open steps and its notes, says in a few lines what is still to do and asks what you want to clarify. It does not hunt for gaps or propose how to build unless you ask: that is `refine` (see [Decisions](#decisions)), where the session asks the questions and proposes how as well as what. When the talk changes something, the session says exactly what will change and writes it only once you agree: the description, a decision, a note, a step's title or detail (`rekall_edit_step`), a step added or dropped, or a replan, which it announces first because it deletes every draft and open step. Only the work still to do changes: running, claimed and done steps are left alone, description text about built work stays as written, and new work is a new step. Nothing is executed: no code is edited, no step moves, nothing is claimed or committed, and opening the session marks nothing running. What it writes shows in the open console as it lands; a step open in its editor takes the new title and detail unless you have edited them there.

Once every step is claimed, **Accept** appears beside the session buttons at the top of the checklist and accepts all of them at once, as ticking each would; it is refused while a step is still open or running. A claimed step is also reviewed from its detail: **Accept** ticks it to done, **Send back** returns it to open for another pass. Sending back seals the detail that pass worked from above the editor (`POST /api/steps/{id}/send-back`), and the detail starts empty for the feedback. The guide stays as it was, so **For you** still says what the step is for. `/rk` hands the next session each earlier pass in a `<previous-pass>` and the feedback in a `<feedback>`, so it builds on what was done instead of reading the feedback as a new brief. The **N awaiting review** count in the pane header jumps to the first one. Moving a task to **Done** accepts everything left in one go: every step that is open, running or claimed turns done (drafts stay, since you are still wording them), and a task without a checklist takes the accepted review line. Tasks already in Done were accepted the same way when Rekall updated. The step node itself only moves a step forward, so a stray click never walks it back; reopening an accepted step is a separate **Reopen** button that arms before it fires.

## Decisions

Before a task runs, choose **Refine** in Decisions. Rekall uses the task’s live session or starts one with the provider selected in the top bar. The session asks one question at a time, explains the options and records each question and confirmed answer with `rekall_decision`. Refinement writes only to the Decisions ledger.

A decision is one record: a key, the question, why it was asked, the options offered, the answer, the details you add later, and the lines of the conversation behind it. It belongs to the task or, optionally, to one step; a task without steps has only task-level decisions. It is **open** until you answer, **answered**, or **on hold** while you find something out, with a note of what you are checking. A changed answer keeps the one it replaced. A decision you correct in the session stays one record; a wrong one is removed the same way.

Every context of the task carries a `<decisions>` block: the task's own records first, then each step's, read when that step runs. A session builds to the answers, asks you before building what depends on an open question, and does not contradict a record marked `[edited by you]`. Decisions are parallel to the plan: they add no count to the header or the Review queue, and nothing waits on them.

## Epics

An epic is a task of kind **Epic**, chosen in the task dialog. It holds no steps: it carries the
concept a feature shares, as a description and notes, and gathers the tasks of its project that
name it in their **Epic** field. Each of those tasks inherits it: `/rk` on one of them loads the
epic after it, in full, marked `inherited`, with its description and notes as part of the brief.

- The navigator keeps a project's epics on a shelf above its tasks that starts closed, each with the
  status mix of its tasks, and opens it when an epic is selected elsewhere; a task in an epic wears the epic's name next to its anchor, and the card above its dossier opens the epic.
- Selecting an epic opens **Overview**, with aggregate progress above the main task table and the
  editable shared description alongside it. The table lists tasks oldest first with their status
  and step progress. A narrow pane stacks the description beneath the table. **Add existing**
  files a task of the project under it (one in another epic moves here), **New task** creates one
  already filed, and a row's cross takes a task out with an Undo. The dossier shows an **Epic
  tasks** card with the completion count, followed by notes.
- A session creates one with `rekall_create_task` and `kind: "epic"`, creates tasks under it with
  `epic`, and files an existing task under it with `rekall_join_epic`.
- An epic belongs to no epic, takes no step, has no flow, is never run (no terminal, no Claude
  Code launch, no run queue) and is never laid on a deployment graph. A task with steps becomes one only through **Convert to epic** on its page, which
  keeps the title, code, status, description, notes, label, issue and time, turns each step into a task
  of the epic in plan order (Done when the step is claimed or approved, In progress otherwise, with the commits logged on it)
  and deletes what an epic cannot hold (the flow's routes, wrapup, commits logged on the task itself, deviations, dependencies, skills,
  pull request link and its own epic), naming each before it converts; a task on the run queue is not converted. An epic with tasks cannot turn back into a task or move to another project.
  Deleting an epic leaves its tasks on their own.

## Dependencies

Epics group tasks and share a brief; they do not order them. A **dependency** does: task B depends
on task A, so the run queue does not start B until A is accepted (all its steps done, or a task
with no checklist accepted, or a task you set to `DONE`). A task that is only claimed still waits
for your review, and the queue says so.

- **Depends on** sits in the task's description header: pick tasks of the same project and remove
  them with their cross. Refused: a task on itself, one that closes a cycle through any number of
  others, a task of another project, and an epic on either side. The same pair twice is a 409.
- A session cannot create or remove one: `rekall-mcp` has no tool for it, since a session able to
  write its own dependencies could unblock itself. `rekall_context` shows a `depends-on` field
  with each task and where it stands.
- `GET /api/tasks/{id}/dependencies`, `POST` (`dependsOnTaskId`) and `DELETE
  /api/tasks/{id}/dependencies/{dependsOnId}` answer with the task's whole list; `dependsOn` on a
  task response lists the ids. Deleting a task removes its dependencies.

## Running in parallel and merging on acceptance

Set **Parallel sessions** in the run queue to two, three or four and the queue works that many tasks at once, each in a git worktree of its own on a `rekall/<task-label>` branch (see Run queue in the sessions guide). Rekall prepares everything and merges the branch when you accept the task:

1. Queue the tasks. Tasks that depend on each other (see Dependencies) never run together.
2. Each task's session, its "Done when" checks and its commit on claim work in its worktree, so the commits land on its branch and your own branch does not move.
3. In the review, a **Branch** panel shows the branch, the commits it is ahead of the project's current branch, the files it changed, and whether merging it would conflict (read with `git merge-tree`, which changes nothing). It has no buttons: acceptance does the merge.
4. When you accept the task, once every revision is accepted, its branch is merged into the branch checked out in the project's folder (`git merge --no-edit`) and then its worktree is removed. A branch whose worktree holds uncommitted files is not merged: the worktree stays and the log names the files (the first five and a count). Rekall looks every five seconds, whatever the task's status, and merges once you have committed or removed them. It commits and deletes nothing itself. A branch that conflicts with the project opens a session on the task (`/rk … merge`) in its worktree: it merges the project's branch in, resolves the conflicts, runs the checks and commits. Rekall looks every five seconds; once the branch merges cleanly it is merged into the project, the session is closed and the worktree removed. If you close that session before it resolves the conflict, none is opened again until the task is accepted anew. A failed merge is abandoned, so your project folder is left as it was. A task whose branch is merged is set to done. The branch and its commits are never deleted by Rekall locally.
5. If you send the task back, the next run uses the worktree when it is still there and makes it again from the same branch when it is not.

A project with a task manager and a folder keeps every task it works on a branch of its own, however the session opens: the run queue, a terminal or chat opened from the console, or **Open in terminal** (which opens the task's worktree, not the project's folder). The branch is made before the session starts and a refusal from git stops the session. A quick task is never put on a branch. Any other task run by hand, or by a queue set to one session, has no worktree; the panel appears only for a task whose branch exists. `GET /api/tasks/{id}/branch` answers the panel (`null` without a branch).

### Pull request flow

With **Merge through a pull request** on (project page, Settings, Repository), steps 3 and 4 change: the branch is not merged locally. A GitLab project says merge request wherever this says pull request.

```mermaid
sequenceDiagram
    participant Agent as Session
    participant Rekall
    participant Host as GitHub or GitLab
    loop each successful claim
        Agent->>Rekall: claim work and record its commit
        Rekall->>Host: push the task branch
        opt first successful delivery
            Rekall->>Host: open the pull request
            Note over Rekall: the task shows a link to it
        end
    end
    Note over Rekall: you accept the task
    opt the worktree holds uncommitted files
        Note over Rekall: the task names them and Rekall waits until they are gone
    end
    Rekall->>Host: push the commits the remote branch lacks
    Rekall->>Host: merge with a merge commit
    alt the pull request conflicts
        Host-->>Rekall: conflicting
        Rekall->>Agent: merge session in the worktree
        Agent->>Host: merge the main branch into the branch, resolve, push
        Rekall->>Host: merge again
    end
    Host-->>Rekall: merged
    Rekall->>Host: close the issue
    Rekall->>Host: delete the remote branch
    Rekall->>Rekall: remove the worktree
```

- Each successful claim pushes the task branch. The first successful push opens one pull request against the project's main branch (the branch its folder is on when none is named). Later claims update the same request. Its body includes the task description, `Closes #<issue>` and the commits recorded when it opens. Delivery failures appear on the task and Rekall retries the pending push.
- When you accept the task, Rekall ensures the claimed work has been pushed, pushes any commit you made by hand in the worktree, and asks the host to merge with a merge commit. After the merge succeeds, Rekall closes the task's issue, deletes the remote branch, removes the worktree and sets the task to done.
- While the worktree holds uncommitted files nothing is pushed or merged: the task names them (the first five and a count). Rekall looks every five seconds, also when you have set the task to done, and goes on once you have committed or removed them. It commits and deletes nothing itself.
- A refused push or a merge the host turns down leaves the checkout in place and shows the reason. On a task set to done Rekall does not ask again: set it back to in progress, which makes Rekall try again, or merge on the host. A host that cannot be reached is tried again if the task was waiting for a clean worktree or is not done.
- GitHub can close the linked issue as part of the merge. If GitHub answers Rekall's close request with a validation error, Rekall checks the issue. A confirmed closed issue counts as success. Otherwise the task shows the error from the close request.
- When the host says the pull request conflicts, Rekall opens a session in the task worktree with the last provider that worked it. The session merges the main branch into the task branch, resolves conflicts, runs the checks, commits and pushes the task branch. Rekall then retries the host merge. If you close the session while the pull request is still conflicting, accepting the task again starts another attempt.
- The task's title row shows the request as a link (**PR #5**, **MR !5** on GitLab), **Merged** once it is, and nothing on a project with the switch off.

## Commits

A task, or one of its steps, keeps a ledger of the commits that built it: the hash, the commit's own subject line as the comment, and the diff it introduced, read from the project's **repo folder** (set on the project's page), or from a **component**'s folder when the commit was made in that component's own repository. A commit remembers its component; none means the project's folder, and the rail groups the ledger by repository once it spans more than one. The console shows the ledger under the description as a collapsible rail, and under each step's detail; a row is the hash, subject and step, with no diff: clicking it opens that commit in the **Changes** tab (`/task/:id/changes?commit=<reference id>`), and it can be deleted by hand.

**Log commit** on the description, or inside a running or claimed step, logs the tip of the repo. The chevron next to it opens a picker over the last 30 commits, newest first, with their subject and age, so an earlier commit can be logged against the task or step instead; rows already logged there are marked. A project with components shows its repositories above the log, and the picked commit is logged against the repository whose log it came from. A hash the log does not reach can be pasted in the same panel, abbreviated or full. A hash that names no commit is refused and nothing is written. Logging the same commit against the same task and step twice is a no-op.

A session does the same over MCP right after `git commit`:

```
rekall_record_commit  anchors="task:VG-12"                 # the tip
rekall_record_commit  anchors="task:VG-12" step="3"        # against step 3
rekall_record_commit  anchors="task:VG-12" commit="a0fd5cc" # an earlier commit
rekall_record_commit  anchors="task:VG-12" component="Site" # the tip of the Site component's repository
```

A logged commit stays out of `rekall_context` until it is chosen for it. Each row ends in an always-visible check that chooses the commit, the rail fills the node of every chosen commit and counts them, and on the **Changes** tab a commit's header carries the labelled **Add to /rk context** button while its chip on the track shows a dot once chosen. A chosen commit travels with the task's context as a `<commit hash="…" step="…">` element inside `<commits>`: its subject, then its diff (capped at 60,000 characters), oldest logged first. Choosing is console-only; `rekall_record_commit` logs but never chooses.

The REST side is `GET /api/commit-references`, `POST /api/tasks/{id}/commit-references/latest`, `POST /api/tasks/{id}/commit-references` (body `commitHash`, optional `stepId` and `componentId`), `GET /api/tasks/{id}/recent-commits` (optional `componentId`), `GET /api/tasks/{id}/changes` (per repository: every logged commit's files and hunks, oldest first, read from git with the stored diff as the fallback, and the uncommitted working tree), `GET /api/commit-references/{id}/diff`, `PATCH /api/commit-references/{id}` (body `inContext`) and `DELETE /api/commit-references/{id}`.

#### Reading Changes in batches

`GET /api/tasks/{task_id}/changes/index` returns a `snapshotId` and the repositories, commit and working-tree sources, and file metadata from that read. The metadata includes paths, change kinds and line totals. A clean task has an empty `repositories` array.

`POST /api/tasks/{task_id}/changes/files` takes the index's `snapshotId`, a `scope` object, and a `files` array of one to eight distinct `{ "componentId": ..., "path": "README.md" }` keys. Use `null` for `componentId` in the project's own repository. A scope with `kind` set to `all` needs no other fields. The `repository` and `working-tree` scopes carry `componentId`. The `step` scope carries `stepId`, and the `commit` scope carries `referenceId`.

Each response entry contains its `file` key, `hunks`, and a `source` object with `kind: "commit"` and `referenceId`, or `kind: "working-tree"`. A file touched by several sources has one entry for each matching source. Batches use the same captured patches as the index.

A malformed request or a file outside the selected scope returns 400. A snapshot belonging to another task returns 404. An expired, evicted, or otherwise missing snapshot returns 409. Request a fresh index before retrying a batch after a 409.

### Commit on claim

A project can commit for the session instead of waiting for it to. The **Commit on claim** switch sits under the **Folder** field on the project page's **Settings** tab and only arms when that folder is a git repository: the strip under it says which branch is checked out and whom git would commit as there (`user.name` / `user.email` as `git config` resolves them in that folder, so the global identity unless the repo overrides it). Outside a repository the switch stays off and says why; on a repository with no `user.email` it arms but warns that the commit will fail until one is set. The setting is saved on the project (`autoCommit` on `PUT /api/projects/{id}`; the server keeps it off whenever the folder is not a repository) and `GET /api/projects/{id}/repository` is what the strip reads.

With it on, a claim commits: `rekall_step … state="claimed"` stages the files the session changed, by name, commits only those, and logs that commit against the step; on a task with no checklist, the Claude-authored `rekall_wrapup` that claims the task does the same against the task. A task with a checklist never commits on its wrapup.

The message says what the work does, never which files it touched. The session that claims writes it, as `commit_message` on `rekall_step` or `rekall_wrapup`: a Conventional Commits subject under 72 characters, a blank line, and a few sentences of body. Without one, Rekall derives it: the subject is the step or task title, typed `fix:` or `refactor:` when the title says so, `docs:` when every file is documentation, `test:` when every file is a test and `feat:` otherwise; the body is the opening of the step's detail (or of the wrapup, for a task with no checklist) as plain prose, headings, emphasis and code dropped, cut at a sentence. Either way the body is wrapped at 72 columns and ends with a `Refs: project:… task:…, step N` line.

Which files are the session's depends on where it works. A task with its own [worktree](#running-in-parallel-and-merging-on-acceptance) owns everything modified there: every modified, new or deleted file git does not ignore goes into the claim's commit, including one edited between two claims, and no snapshot is taken. In the project's own folder, where your unfinished work may sit too, it is decided against a snapshot Rekall takes when the step (or, on a task with no checklist, the task) starts running: every file already modified then, with a hash of its content. A file new since, or whose content differs from its snapshot, goes into the commit; a file that was already modified and has not changed since stays where it is, and the answer names it (`Left out because they were already modified before this work started: notes.txt.`). When every modified file was already there, nothing is committed. When there is no snapshot (the step started before snapshots existed, or git could not be read then), everything modified is committed and the answer says `No snapshot … so everything modified was committed`.

The message is typed from the committed files only. A clean tree commits nothing and says so; a git refusal (no identity, a hook, a folder that stopped being a repository) is reported in the tool's answer and the claim stands either way. `rekall_context` marks such a project with an `auto-commit` field telling the session not to `git commit` itself.

A file edited in a task's worktree after the last claim would be committed by nothing, so the [guard hook](sessions.md#worktree-protections) refuses the session's first stop while all the work is claimed, not yet accepted, and the worktree holds uncommitted files. It lists the first five and counts the rest. The way out is to claim the last claimed step again, or to write the wrapup again on a task with no steps: Rekall commits what changed, queues the push on the pull request flow, and the step stays claimed. Deleting a file that should not be kept works too. Nothing is committed once the task is accepted.

## Quick tasks

A small change does not need a task with a description, a run and a review. In the composer above the task list,
on a project's page, one text field takes the change: press Enter, or **Start quick task**, and Rekall makes a task from
it (its first line is the title, the whole text the description), opens a session on it and starts
the timer. Shift+Enter goes to a new line. The key needs the project's folder; its menu, **Plan a task…**, opens the New task dialog with the text as the title instead. Across projects, a picker beside the key names the project. Any number of quick tasks can be worked on a project at once.

When the session writes its wrapup and the commit on claim did not fail, Rekall accepts the task
itself. The task then shows **Quick** and **Auto-accepted** beside its title, and the wrapup, the
commit, the tokens and the time are kept like any task's. A failed commit, or a wrapup you wrote by
hand, leaves the task claimed for you to review. Accepting is never final: a revision of the description asks an
auto-accepted task for another pass. In a project's task list the **Type** filter shows only quick
tasks, or leaves them out when you tick the other types.

## Description review

A task with no checklist walks the same line at task scope: **open**, **running** while a terminal is open on it with no step target, **claimed** when a Claude-authored wrapup lands, **accepted** when you accept it in the console. Nothing new is typed for it: running follows the terminal and claimed follows the wrapup write. `/rk` tells the session to write that wrapup itself once the description's work is done, so a run queue, which waits on the claim, goes on to the next task. The description pane shows the running pill and a review bar. On **running** there is no Accept, because nothing has been claimed yet: the bar says which pass is running and on which revisions, and the task goes back to open if the session ends before it writes the wrapup. On **claimed** the bar lays out what the last pass did: the reply to each revision it took, any revision left without a reply, and the commits logged since the pass started (with no pass, the commits alone), next to **Accept** and **Open the wrapup**. If revisions are still waiting, Accept becomes **Accept anyway**, with a tooltip counting them, and **Run revision** is in the bar under the review bar. Accepting offers to also mark the task done. It arrives on the same `GET /api/steps/stream` connection as a `task-review` frame, the wrapup that claims it rides the same connection as a `wrapup` frame so the pane shows the new text with the claim rather than on the next reload, and `PATCH /api/tasks/{id}/review` is the console-only Accept. Adding a first step retires the task-level line and the checklist takes over.

### Revisions of the description

What you want changed after a run goes into the description itself: edit it, and a session works the difference. There is no second box to write in. The **Revisions** tab next to **Description** in the description window lists every change made this way, with a count and an accent dot while one waits for a run or a session is on one.

A change counts as a **revision** once the task has been evaluated (it has a wrapup, a started step or a review line past open). Rekall keeps the text before and after and shows the change as a diff on the revision's card; further edits rewrite the waiting revision, and editing the text back removes it. **Discard** on a waiting revision puts the earlier text back.

A revision is applied either **on the work** or **on the plan**, chosen with the switch in the bar that appears under the header while a revision waits: on the work, the session implements the difference on top of what is built; on the plan, it redesigns the draft and open steps from the difference and builds nothing. A task with steps starts on the plan, one without on the work. The same bar holds **Run revision**, the only button, and **See the changes**, which opens the tab.

A revision **waits for the next run** until you press **Run revision**. That starts a **pass**: a session on `/rk … revise` (typed into the live session on the task, or a terminal opened for it, with the view staying on the description) takes every waiting revision at once, plan revisions first, and they become **in pass N**. Edits you make while a pass runs keep waiting and form the next one; a second pass cannot start until the first one ends. The session answers every revision with `rekall_feedback`, and each becomes **applied**: sealed, dimmed, with the session's reply below it. If the session ends before answering one, it goes back to waiting.

The tab reads newest first: what waits for the next run, then one group per pass, then a folded **Before passes** group for revisions applied before passes existed. A running pass shows a live marker and how many of its revisions are answered; the newest pass is open and older ones fold to a line per revision with its reply. A `feedback` frame on the event stream refreshes the list.

## Review queue and notifications

**Review** in the top bar counts claimed steps and whole tasks that are waiting for you. Open a row
to read its evidence and accept it or send it back with feedback. Use **Next** and **Previous** to
move between claims, or filter by company, project or task. The last decision can be undone from
the Review header while the affected work is still in the state that decision left it in.

Proposed [knowledge changes](projects.md#knowledge-changes) are not part of that count. Review lists them under the claims, one row per project with how many wait, the tasks they come from and how many are out of date, and the top bar counts them beside the claims.

When something joins the queue while the console is hidden or another app has the focus, Rekall posts a system notification: through the native bridge in the desktop app (`rekall-app/desktop/src/bridges/notifier.rs`, the system asks for permission the first time), through the browser's Notification API elsewhere. What was already waiting when the console loaded never notifies. The end of a search for unused images, or of their deletion, posts one under the same conditions ([data](data.md#unused-pictures)). **Settings > Review and notifications** turns both off; the choice is stored on the machine, and in a browser that is also where permission is asked, since a browser grants it only from a click.

