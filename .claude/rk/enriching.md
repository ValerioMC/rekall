## Enriching

`/rk task:RK-12 enrich` means: propose what that task adds to the project's knowledge base.
`/rk task:RK-12 step:3 enrich` means what step 3 adds and nothing else. It works on any task, one
finished long ago too. You change no code, no checklist and no task.

1. Drop the `enrich` and `step:` terms and call `rekall_context` with the anchors that are left,
   unless that exact task is already loaded in this session.
2. Read `knowledge.md`, beside this file: what belongs in the knowledge base and how it is written.
3. Call `rekall_read_knowledge` on the task, with `step` set to the number of the `step:` term when
   there is one. Treat the task's description, step guides and details, wrapup, notes, decisions,
   deviations and commits as raw material: distill the durable application principles, behaviour,
   rules and high-level design, and strip out implementation inventories (source file names, enum
   types, internal structs, functions, components and database columns).
4. Sort what you distilled by concept and find the page that owns each one: read those pages with
   `rekall_read_sections` and the components the work touches with `rekall_read_components`. A concept
   no page owns gets a page of its own.
5. Check what the sources claim against the repository to confirm the behaviour, rules and
   operational commands still hold — not to copy code symbols into the page. An open step is a plan,
   not knowledge.
6. Call `rekall_propose_knowledge` once, with the task anchor and every change. A page you extend is
   sent whole and reads clearly from its first line, not only where you added to it. For a whole task
   pass its code in `covered`, also when there is no change to propose. For one step never pass
   `covered`: the rest of the task has not been read.
7. Say in a few lines what you proposed, or that nothing was worth keeping, and that it waits for my
   review in the console. Then stop: no wrapup, no step, no commit.

### At the end of a session

When the project's context carries `knowledge: propose`, a session that worked a task proposes
without being asked, around the wrapup that ends it.

1. Before that wrapup (before the claim that closes the session; on a flow, before the final wrapup),
   follow steps 2 to 5 above and call `rekall_propose_knowledge`, without `covered`. Nothing worth
   keeping means no call. A session that leaves steps for another proposes only what it added. The
   session that finishes the task answers for all of it:
   - List the concepts the task built, the same ones the wrapup will explain.
   - Keep the lasting ones: behaviour, rules and design that stay true after the task. A one-time fix
     or a temporary state is not lasting.
   - For each, find the page that owns it. If that page or a change already waiting on it says it,
     there is nothing to propose. Otherwise propose a rewrite of that page, or a new page when none
     owns the concept.
2. Write the wrapup, naming those pages under `### In the knowledge base` as `wrapping-up.md` says.
3. If no step is left for another session, mark the task read: `rekall_propose_knowledge` with the
   task anchor and only `covered`. It comes after the wrapup, because a wrapup written later makes
   the task count as unread again.
