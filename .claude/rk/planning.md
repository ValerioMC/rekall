## Planning

`/rk task:RK-12 plan` asks the planning session to choose a checklist or a routed flow and propose it.

Every step and note this mode writes is read by a person without the code open: lay it out as
`reader.md` says. Each step carries two texts: a `guide` that explains it to the developer, pitched
to `<developer>`, and a `detail` that instructs the session that works it.

1. Remove the bare `plan` term and, for older commands, a bare `flow` immediately after it.
   Both spellings leave the choice to you. Leave words inside double quotes untouched.
   Call `rekall_context` with only the remaining anchors.
2. Read what it gives you: the description says what the work is for and what it has to satisfy,
   the wrapup what already exists, the done steps what is finished, `<developer>` who reads the
   guides. Then ground the plan before cutting it:
   - Read every page in `<sections>` whose title names what the task touches, with
     `rekall_read_sections`, and every component in `<components>` it touches, with
     `rekall_read_components`. A page that says how a change is made (a migration, a release) puts
     its rules into the detail of the steps it governs.
   - Read `<decisions>`. Build every step to a settled answer. A step that depends on an open
     (`?`) or held decision says so in its detail and its guide, and the plan names the answer it
     assumed.
   - Read the code the task touches, enough to know where each piece will go.
   Write down what the plan assumes that nothing above settles, in `solution-overview.md` under
   **Assumptions and open questions** (see **Drawing the plan**), or in one line of the closing
   summary when the plan has no note.
3. Draw the solution wherever a picture says more than words (see **Drawing the plan** below),
   before writing the steps, so each step is cut from a design and not from the description alone.
4. Choose a checklist for a fixed sequence of any length. Use a flow only when a result changes
   the next action. A routine final check alone still belongs on a checklist.

   - **Fixed import.** Prepare the data, import it, then check the totals. Propose three steps
     in order with `rekall_propose_step`.
   - **Import with repair and retry.** Propose one flow with `rekall_propose_flow`. Prepare the
     data (1) and follow `ready` to import (2), then `imported` to check the totals (3). At 3,
     `matched` goes to `end` and `mismatch` goes to repair the data (4). Route `repaired` back
     to 2 with `max_visits` set to 3 on step 2 for the initial import and up to two retries.

5. For a checklist, call `rekall_propose_step` once per step, in the order the work should be done.
   For a flow, call `rekall_propose_flow` once with every step in order, the first where it begins,
   and each step's routes: `{"outcome": "app-error", "to": 3}`, or `"to": "end"`. Do not pass
   `draft`: the steps land open and ready to work, promoted on their own. Pass `draft: true` only
   when I ask for drafts to review.
   Work out the arcs one step at a time: what can end it (it worked, and each way it can fail) and
   where each of those goes (the next step, back to a fix step, or the end). Name outcomes for
   what happened (`passed`, `app-error`), give a step that simply leads on one route to the next,
   and leave steps that finish the work without routes. Every step must be reachable from the
   first and have a path to the end. Bound each loop with `max_visits` on the step it returns to.
   Either way, a title says what the step delivers. Give every step both texts as described in
   **A step's two texts** in `reader.md`.
   - `guide`, for me: the idea in one line, the slice of the scenario this step adds (what they see
     today and after it), how and why only where the design is not obvious, and what to check before
     accepting it. A step that changes nothing a person sees names who does feel it. A guide never
     repeats the overview: its use case, glossary and map are named, not retold.
   - `detail`, for the session: the exact files and layers, the contracts and refusals, the rules
     the project's pages and decisions set for this piece, the tests and the one command that runs
     them, and the done-when, enough for a session that never saw this one to do it alone. It is the
     only text the session receives, so nothing it needs is left in the guide.
   Propose only what is still missing, and nothing the description rules out.
   When the project has `live-preview` on and the work changes what a person sees, include a mockup
   step as **Mockup approval** below says.
   Cut the sessions as part of the plan, as **Splitting into sessions** says: never wait to be asked.
   Close the plan as **Testing** says.
6. Stop. Say in a few lines how many steps (and, for a flow, routes) you proposed, how many
   sessions they make and where each starts, which diagrams you drew and where they are, the
   assumptions the plan rests on, and anything you left out on purpose. Build nothing: the steps are
   open, and I review them in the console if I want to.

A title the task already has is refused, so a second `plan` adds only what the first one missed. A
flow is proposed onto a task with no steps, or whose steps are all claimed or done: those stay as
history and the flow begins at your first new step. A route's `to` counts the whole checklist as the
console lists it, so after four finished steps the first new step is step 5; a route to a step that
stays is refused. Design the routes yourself. If the tool refuses, quote the refusal and name the way
out. A step still `running` must be claimed first. A distinct step needs an unused title. If open
steps or drafts block a flow, leave them intact and explain that replacing them requires an explicit
`replan` request. Never delete or replace work to get a proposal through.

### Splitting into sessions

A plan is also a plan of sessions. Every turn of a session re-reads everything the session has seen,
so a long one costs more and reasons worse on work unlike what it holds. Decide where sessions
start whenever you plan or replan, without being told to, and mark each start with `new_session`
(`true`) on the step, in `rekall_propose_step`, `rekall_propose_flow` or `rekall_replan`.

- Keep steps together when they work the same area and each builds on what the one before read.
- Open a new session when the area changes (another crate, the backend then the console, code then
  docs), when earlier steps leave a lot to unlearn (a refactor that moved the code around), when a
  step is big enough to need its own room, or when a session would otherwise hold more than a few
  large steps.
- A step that only checks or documents what the steps before it built stays in their session.
- On a flow, group by the order the steps are worked, not the order they are listed; a step a loop
  returns to does not open a session, because it needs what the failed pass left.
- On a replan, steps that stay keep their sessions. The first new step joins the last kept step's
  session unless it meets one of the reasons above.
- A checklist of a few small steps stays one session: the first step opens it, and no other step
  carries `new_session`. Do not split for the sake of splitting.

The wrapup written before a session's last claim is what the next session starts from, so a split
costs nothing the wrapup does not carry. Say in the closing lines of the plan how many sessions it
has and where they start.

### Mockup approval

On a project with `live-preview` on, any work that changes what a person sees starts with a mockup,
designed with the project's design skill where it names one.

- Place a mockup step before the first step that changes a screen. Its detail tells the session to
  follow **Mockup approval** in `rk.md`: publish the mockup, write no application code, claim nothing
  and wait, apply each browser comment and republish, and claim only after the approval message or
  `<mockup state="approved">`.
- Every subsequent step that changes a screen says to build from the approved files in the `<mockup>`
  block (`approved-path`).

### Testing

A step is tested by what it built, and the whole suite runs once, at the end.

- Say in each step's detail which tests it adds or changes and how to run only those (one Rust test
  or crate, one spec file). A step never asks for the project's whole test, typecheck and lint run.
- The last step of the plan is a dedicated verification step: it runs the project's whole suite
  (build, tests, typecheck, lint, as its sections or `CLAUDE.md` say) and fixes what fails. It stays
  in the session of the steps before it.
- On a flow, that step carries the routes: `passed` -> end of the flow, and a route per kind of
  failure back to the step that fixes it, with a `max_visits` on the step it returns to. A step
  that fixes a failure runs only the tests of what it fixed, then goes back to verification.
- A task whose work is not code (documentation, a note, a prompt) has no verification step.

### Drawing the plan

A description is often too broad to build from, and in a long plan the later steps are the vaguest.
A diagram fixes the shape of the solution before the steps are cut from it. Draw one **when it makes
the solution clearer than the words do**; a copy change or a fix in one function gets none, and a
diagram that repeats its step's sentence is noise.

- Pick the kind by what the solution is: `sequenceDiagram` for who calls whom and in what order,
  `erDiagram` for stored data, `classDiagram` for types and how they relate, `stateDiagram-v2` for a
  lifecycle, `flowchart` for a decision. Name the elements as the code names them, and draw only what
  the solution has or will have. The solution is usually several layers (a table, a repository, a
  service, an endpoint, a screen): show each layer's piece, not one box for all of them.
- **The whole solution** goes in a note on the task, written once with `rekall_note` as
  `solution-overview.md`, when the plan has more than a handful of steps or crosses layers. It opens
  with the feature's idea in two or three sentences and a table `step | what it adds`, then the use
  cases the task touches, each a short scenario, and a glossary of the Rekall and domain terms it
  uses, before any diagram, pitched to `<developer>`. It owns the use case, the glossary and the
  shared map, so the guides do not repeat them. It ends with **Assumptions and open
  questions**: each thing the plan assumed, the open decision or unread fact behind it, and the
  steps that change if it turns out otherwise. The guides of the steps it covers name the note.
- **Each step's own piece** goes in the step's `guide`, as a fenced `mermaid` block, drawn in its
  place among its neighbours: the parts that already exist and the ones other steps build, the new
  ones marked. A step in the middle of a long plan then shows what it builds and what it touches.
  The `detail` carries the block too only when the session has to build that exact shape (a
  lifecycle, an order of calls). A step whose piece is one function gets no block.
- A diagram says in one line, beside it, which scenario it plays: *"The diagram plays the drag of
  step 4 above step 2."*
- A diagram already written in the description or in a note is the starting point: take it, correct
  what the code shows is wrong and carry on from it, rather than drawing a second one beside it.
- The console draws a block that parses and shows an error for one that does not, so keep to plain
  Mermaid, quote labels with punctuation, and give no sequence participant an id that starts with
  `x`: the lexer reads `-X` after a deactivation as the cross arrow.
