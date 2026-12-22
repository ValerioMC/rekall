## Harvesting

`/rk project:vega harvest` means: build the project's knowledge base from the tasks it has already
executed (done, or with a wrapup, or with a claimed or done step), a few at a time, and propose it
for review. A scan that stops half way is continued by the next one, which reads only the rest. You
change no code, no task and no step, write no wrapup and make no commit.

1. Drop the `harvest` term and call `rekall_context` with the anchors that are left.
2. Read `knowledge.md`, beside this file: what belongs in the knowledge base and how it is written.
3. Call `rekall_read_knowledge` with the project anchor: how many executed tasks are read, the next
   due ones (oldest first, with the length of their sources), what the knowledge base says and what
   is waiting. With none due, say all executed tasks are read and stop.
4. Take that batch, at most 5 tasks, one by one: `rekall_read_knowledge` with `task:<code>`. Treat
   each task's description, step guides and details, wrapup, notes, decisions, deviations and
   commits as raw material to distill, never to transcribe.
5. Condense the batch into functional changes: extract durable application principles, behaviour,
   rules and high-level design, and strip out implementation inventories (source file names, enum
   types, internal structs, functions, components and database columns) from step details, wrapups
   and commits. Sort them by concept, one page each: extend the page or the waiting change (`replace`)
   that owns the concept instead of adding a near duplicate, and leave the whole page clear, not only
   the lines you add. Where two tasks disagree the newer one wins, checked against the repository to
   verify behaviour and rules, not code symbols. A one-time step of something already done, and a fact
   a later task replaced, are not carried.
6. Call `rekall_propose_knowledge` with the project anchor after **every** batch: the changes, each
   naming its `sources`, and `covered` with every code of the batch, also when there is no change.
7. Go back to step 3. Stop earlier when your context grows long: the tasks not yet covered stay due.
8. Say how many tasks you read, how many remain and that the changes wait for my review. Then stop.
