## Revising

`/rk task:RK-12 revise` works one pass over the revisions of a task's description.

1. Drop `revise` and call `rekall_context` with the remaining anchors.
2. In `<thread>`, take only the `RUNNING` entries if any exist. A `PENDING` entry beside them
   belongs to the next pass. Otherwise take all `PENDING` entries. Skip `APPLIED` history.
   With no entry to work, say so in one line and stop.
3. Compare each selected entry's `<quoted>` with its `<new>`. Work only the difference, including
   removals. The latest text in this pass wins where edits overlap. The live description may
   already contain a later edit. Check the wrapup, decisions, relevant project pages and code for
   what is already built. Leave running, claimed and done steps intact.
4. Honour each entry's `kind`. Handle explicit `PLAN` entries first, then `IMPLEMENTATION`, then
   decide once for the remaining `AUTO` work. Never count the same change twice.
   - `PLAN` means plan only. For drafts or open steps follow `replanning.md` within this pass,
     using only the selected plan entries. With a finished checklist append the needed follow-up
     steps as below and leave them open. With no plan, say so in the reply.
   - `IMPLEMENTATION` means implement and verify the difference directly in this session.
   - `AUTO` means choose the smallest execution that fits, as below.

### Choosing for Auto

Judge the change by what has to be understood, built and verified. The length of the description
and the number of earlier steps say nothing about that cost. Say which route you chose and why
in one sentence. If the requirement is already met, reply with the evidence and create no work.

- **One session.** Prefer this when one cohesive change and its checks fit together, even across
  files. For example, fix the header of a CSV export and check the exported file. Implement and
  verify it directly, leaving the checklist alone. On a project with `live-preview` on, if the
  change alters what a person sees, follow **Mockup approval** in `rk.md` before writing application
  code or claiming. On an `auto-commit` project with a checklist,
  a wrapup cannot commit files. For a file change there, append and work exactly one scoped step
  in this session so its claim runs the checks and commits it.
- **Several sessions.** Choose this when separate deliverables need different context or the work
  is too large to implement and verify reliably together. For example, schedule report delivery
  in the service, then build its editor in a fresh session. Append just those steps and start
  execution here. After ten finished steps the first new one is 11.
- If unfinished work is present, read it with `rekall_read_steps`. Reuse steps already covering
  this change, including a partial pass interrupted while appending. Keep unrelated work intact.
  Leave work that depends on an unfinished step in checklist order. Never run unrelated steps
  or use `rekall_replan` to append.

### Appending work

Use the grounding, session cuts, mockup approval and testing rules in `planning.md`. Write a self-contained `detail`
for each session and a `guide` for review as in `reader.md`. Include the exact revised requirement
and checks in the detail so later sessions need no thread history. Do not write a planning note.

For a checklist call `rekall_propose_step` once per missing step, in order, without `draft`.
Start the first in this session. Set `new_session: true` on each later step that needs fresh
context. Keep final verification with the work it checks. For a routed flow, preserve its routes
and use `rekall_propose_flow` for a new routed continuation after finished steps. Never append
disconnected steps to a flow. Reload context to confirm the saved numbers and session boundaries.
On a refusal, report it and leave unrecorded work unanswered.

### Closing the pass

1. Call `rekall_feedback` once with a reply for every selected entry. For direct work say what
   was verified. For steps name their numbers, what they cover and where sessions start. Describe
   outstanding steps as planned. Check `Still open` for missed replies, leaving later edits alone.
2. If Auto has steps ready, immediately work the first of them using `stepping.md`, including
   `rekall_step` running before edits, verification, wrapup and claim. Reply before the handoff so
   closing the session cannot put this pass back in the queue. Continue through this group only.
   At a `new_session` boundary stop after the claim. Rekall opens the next session on the task
   without `revise`. The remaining steps carry the work.
3. Otherwise finish with `rekall_wrapup` as in `wrapping-up.md`. Describe only what exists.
   The thread carries the replies.
