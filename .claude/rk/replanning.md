## Replanning

Read `planning.md` too: this mode applies its rules. Every step and note it writes is laid out as
`reader.md` says, and every new step carries a `guide` for me and a `detail` for the session.

`/rk task:RK-12 replan` means: redesign the steps this task already has.
`/rk task:RK-12 replan "also cover the csv export"` means the same, and the
quoted text is what I noticed the plan missed, in my words. It is not an anchor.

1. Drop the `replan` term and the quoted text, and call `rekall_context` with the anchors that are
   left. The anchors string never carries the quoted text.
2. Read the `PLAN` entries of the `<thread>` block, only the `PENDING` or `RUNNING` ones: the
   difference between an entry's `<quoted>` and `<new>` text is the requirement, alongside the quoted
   text of the command when there is one. An `APPLIED` entry is history and is not read as work. Read what the context gives you and ground the plan as in `planning.md`
   (pages, components, decisions, code), and read the steps that are there: which are done, which
   are running or claimed, which are open or drafts. The context shows only a step's detail, so read
   the draft and open ones with `rekall_read_steps` to see their guides too. Work out what is wrong with the open
   and draft ones, and what still has to be built. With quoted text, that is what to find: read it
   as the new requirement, change the open and draft steps it touches, keep the ones it does not,
   and add the steps it needs.
3. Decide checklist or flow and work out the arcs as in `planning.md`. Steps that are running,
   claimed or done stay and are not planned again, so the new steps follow them. That does not
   decide against a flow: design the routes yourself, numbering every `to` over the whole checklist
   as the console lists it (after four steps that stay, the first new step is step 5). The kept
   steps need no route into the new ones, since the flow begins at your first new step, and a route
   to a kept step is refused. A kept step that is still `running` refuses a flow: claim it first,
   and if the tool refuses, quote the refusal and name the way out. Draw the new steps as in **Drawing the
   plan** in `planning.md`, starting from the diagrams the task already carries and correcting them; a note that
   already holds the overview is rewritten with `replace: true`. Cut the new steps into sessions as
   **Splitting into sessions** in `planning.md` says, without being asked. When `live-preview` is on
   and the revised work changes a screen without an approved mockup yet, apply **Mockup approval**
   in `planning.md`.
4. Call `rekall_replan` once with every new step. It deletes the task's draft and open steps and
   lays the new ones in a single transaction, and refuses the whole plan when any part is wrong.
   Pass each step's `guide` and `detail`, and leave `draft` out, as in `planning.md`. To drop a single step that belongs on no plan, call
   `rekall_delete_step`.
5. When `PLAN` entries (`PENDING` or `RUNNING`) drove the plan, call `rekall_feedback` once with a reply
   per `PLAN` seq, naming the steps it changed. Inside a `revise` pass, `revising.md` makes this call
   for every entry of the pass, so make it there once.
6. Stop, unless this runs inside a `revise` pass: that pass goes on to its other entries. Say in a few lines how many steps were deleted, how many were laid, how many sessions the
   new steps make and where each starts, which steps stayed and anything you left out on purpose. Build nothing.
