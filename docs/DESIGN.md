# Rekall - Design Document

Status: label, title and description on projects and tasks; notes that belong to one task; one
wrapup per task, written by Claude and corrected by hand; a step checklist a session moves along
and a person ticks done, optionally routed into a flow

Rekall stores the structure and the working context of the projects and tasks you work on, and
hands them to the chosen session provider over MCP. A session can write the wrapup of
a task, which is what that task's implementation currently looks like, and the state of a step,
which it can move from open to running to claimed. The last tick, done, is a person's.
The console uses the saved provider by default and lets a person override it for a single task
launch. The menus show availability and use the chosen provider's saved options.

---

## 1. Problem

A folder per project, a subfolder per issue, markdown files inside. It works because Claude Code
can read files, but:

- No structure. What a task belongs to exists only as prose repeated in every `CONTEXT.md`.`
- Duplication. Cluster coordinates and credentials are copied across files and drift.
- Loading a task into context means naming the right files by hand, every time.
- Nothing says what the work currently *is*. Every session opens by reading the code back to
  find out what it already does, because the notes record how things were decided and never
  what they became.

Target: type `/rk task:VG-12` and have the full context
loaded in one call, including its notes.

---

## 2. Decisions

| # | Decision | Rationale |
|---|---|---|
| D1 | Real tables with real foreign keys, each leading an index | A note can never point at a deleted task. SQLite indexes no foreign-key column on its own, so every one leads an index (the `schema_indexes` test of `rekall-store` fails otherwise) and deleting a parent does not scan its children. A visit, route, snapshot or check result that names a step and its task references the pair `(task_id, id)` of the step, so the two cannot disagree (migration `079-step-owned-task-keys`; `token_usage` keeps a single-column key because `SET NULL` on a pair would clear its task). On an app whose only job is to be a reliable memory, silent dangling references are the failure mode that matters. |
| D2 | Claude reads everything and writes a few narrow things | `rekall-mcp` depends on `rekall-core` and never on `rekall-http` or `rekall-console`, so no controller and none of the console's catalog services are on its classpath, and every read runs in a read-only transaction. The exceptions are `rekall_wrapup`, which replaces one task's wrapup; `rekall_step`, which moves a step from `open` to `running` to `claimed`, follows a flow's route on a claim, and cannot reach `done`; `rekall_record_commit`, which logs a commit against a task; `rekall_propose_step`, which can only add one step, a draft when asked; `rekall_propose_flow`, which can only lay steps and the routes between them onto an empty task or after claimed or done steps, as drafts when asked; `rekall_replan` and `rekall_delete_step`, which can only delete draft and open steps of a task, the first inside the transaction that lays their replacement; `rekall_edit_step`, which can only rewrite the title, the detail or the named languages and frameworks of one draft or open step; `rekall_create_task`, which can only add a `TODO` task or epic whose steps, a checklist or a flow, start open; `rekall_join_epic`, which can only file one task under an epic of its project; `rekall_description`, which can only replace the description of one task, whole, opening no revision and keeping no copy of the old text; `rekall_note`, which can only add a new note to one task; `rekall_feedback`, which can only answer open entries (waiting or in a pass) of one task's thread by their seq; `rekall_project_section`, which can only add a section to a project or rewrite the body of one that already has that title, and `rekall_component`, which can only add or rewrite one component, both of them only as a waiting change on a project that reviews what sessions write; `rekall_diagram`, which writes a validated diagram or replaces one on the same project; `rekall_walkthrough_answer`, which can only add a session's answer to a question asked about one step of a stored walkthrough; `rekall_inventory`, which can only replace one project's dependency list; `rekall_assess_vulnerability`, which can only write a verdict on one exposure the project already has; `rekall_propose_knowledge`, which can only record changes to a project's knowledge base that wait for a person and mark its tasks read; `rekall_principle`, which can only add one principle under General, a language, one of its frameworks or a project, filed under an existing topic, or rewrite one found by its title, creating a missing language or framework, and can create no topic, delete no principle and change no project's choice (`rekall_read_principles`, beside it, writes nothing); `rekall_load_principles`, which can only add the names of languages and frameworks the project follows to one step that is still to work, or to a task with no steps, removing none; and `rekall_preview`, which prepares, publishes or stops a static mockup for one task. |
| D3 | Markdown content lives in the database | One backup target, reachable through MCP, searchable. |
| D4 | One entry point, and it is a slash command | A session begins with `/rk task:VG-12`, not with a question. Reaching a record through a natural-language query costs several turns and a few thousand tokens before any work starts, and it is the part that fails when the model guesses the wrong entity. An explicit anchor removes both. |
| D5 | The model is fixed at compile time | There is no runtime meta-model and no DDL engine. Company, project, task and document are fixed SeaORM entities; adding a new kind of record is a model and a migration, not a screen. The status, state and kind columns of `project`, `task`, `task_step`, `run_queue`, `run_queue_item`, `external_connection` and `task_feedback` carry a `CHECK` of the stored names of their enum (migration `078-enum-and-scope-checks`): a new variant of one of those enums needs a migration that rebuilds its table. |
| D6 | Modular monolith, single process, embedded database | Single user, localhost. The application has to be reachable with one command or it will not get used. Localhost is enforced, not assumed: `LocalAccessFilter` refuses a peer that is not loopback, a `Host` that is not this machine and an `Origin` from another site, since nothing here authenticates and the API can open a terminal. |
| D7 | What a record is called and what an anchor resolves are two columns | One column serving both jobs would mean a rename breaks anchors written down elsewhere, and makes every name a compromise between readable and typeable. `label` is a slug and is the identity; `title` is prose and is free. See §4. |
| D8 | A task carries one wrapup: it explains the state of what was built, and is not a log | The thing that costs a developer or session its first twenty minutes is reconstructing what was built, how it works and what state it is in. A note cannot answer that: notes accumulate, and the reader has to synthesise the current state out of them. A wrapup is that synthesis, written once and overwritten thereafter. Its own table, because notes accumulate on a task by construction and "one answer per task" has to be a constraint rather than a convention. See §4.1. |
| D9 | An export's diagrams are drawn by the console and sent with the request, and its file is stored and downloaded by link | The server has no browser, and the console already draws Mermaid: it draws each fence again on a light palette (`diagram-palette.ts`), takes a PNG and posts `{ source, png }` pairs beside the choice, so `rekall-export` only places pictures it is handed and a fence with none becomes an error paragraph, never a failed export. A finished file is stored in `project_export_file` and the person downloads it from `GET /api/exports/{id}/file`, a plain attachment link, as the desktop shell already saves a backup, so the console handles no blob and an export can be fetched again until it is deleted. |
| D10 | Every text a session saves is read by a person first, and a step explains apart from instructing | A session writes with the code loaded, so a step, note or deviation can be accurate and still unreadable to the person who reviews it in the console without the code. `.claude/rk/reader.md` opens on that rule and on one standard for every text (one concept per section under a heading that names it, the explanation before any code name, the form the content asks for, only what is essential, and what only a session needs kept last), then sets one order for every text written for the developer (scenario, what changes, the parts involved in plain words then code names, terms, the work), each part only where the text needs it. Three rules keep a plan short: a guide opens with its idea in one sentence and the overview opens with the idea and a table of what each step adds; each fact has one owner (the overview holds the use case, glossary and shared map, a guide only its slice and its checks, the detail the instructions, and a term is defined once per plan); and a guide is about 150 words, 250 for a step across layers, and a guide's first paragraph and its checks start with the bold lead-ins `**The idea.**` and `**What to check.**`, which the console's For you pane reads to show the idea first and the checks as a numbered list (a guide without them reads as plain markdown); the modes that write such text point to it, and the MCP tools that write a task, a step, a note, a deviation or a decision end their descriptions with its short form (`reader!` in `rekall-mcp/src/texts.rs`), so a client that never reads the modes gets it too. Project knowledge carries its own contract beside it: `.claude/rk/knowledge.md` keeps knowledge pages on durable application principles, domain behaviour, rules and high-level design (plus operational addresses and external interfaces) rather than source file names, enum types or code wiring, and on one concept per page, explained in plain words before its rules; every knowledge `/rk` mode points to it, `knowledge!` in `rekall-mcp/src/texts.rs` appends its short form to `rekall_propose_knowledge`, `rekall_project_section` and `rekall_propose_page_discussion`, `task_sources_text` frames raw task records as material to distil, and `<developer>` applies to knowledge pages too. Explaining and instructing have opposite needs, so a step carries two texts: a guide that explains it to the developer and a detail that instructs the session, the only one `<steps>` renders. The developer profile tunes the depth of what is written for the developer and never replaces the rule; without one, sessions write for an experienced engineer new to the repository. A diagram carries the same thing as data: a `Scenario` on `DiagramDocument`, required on every diagram a session writes (`DocumentValidator::validate_generated`) and optional on an imported or older one, and the console opens a walkthrough on it. A walkthrough a session writes also carries a `DiagramExplanation` (the direct answer, the invariants and `WalkthroughChapter`s over message ranges), so it answers the developer's question before it draws a call trace. |
| D11 | Pictures are files beside the database, addressed by URL in the markdown | The database stays text. A picture is copied to `images/<company>/<project>/...` beside the database file and the markdown holds its address, `/api/images/...`. The address is the picture's identity: renaming or moving a record moves no file, so no link breaks, and the eight characters of the content's hash in the name keep two pictures from overwriting each other. Only a `PicturePath` names a file there, the format is read from the content and never from the extension, and a picture is at most 10 MB. A database that is not a file keeps no pictures. Every backup zip holds them under `images/`, so it restores on its own; the price is that each kept backup repeats every picture, a download reads the zip into memory and an uploaded restore stops at 1 GB. A restore only adds and overwrites pictures, and takes no entry that is not a `PicturePath`. |

Non-goals: multi-user, authentication, remote deployment, vector search.

---

## 3. Module structure

```
rekall/
  rekall-kernel/     RekallError, Id, Instant, the string helpers and logged best-effort cleanup: the vocabulary every layer shares
  rekall-store/      one folder per domain: SeaORM entities with their state rules and the queries over them; the SQLite connection and migrations
  rekall-diagram/    the diagram format: its scenario, explanation, Mermaid sheets, code links, JSON form, validation; depends on nothing of Rekall's
  rekall-export/     a project's pages as a PDF or Word file: the document model, the markdown it is read from and the two writers (`DocxWriter`, `PdfWriter`); depends on nothing of Rekall's
  rekall-core/       the services the MCP tools may use and every port, one folder per domain: context assembly, the step and review lines, flows, wrapups, notes, time entries, token usage, vulnerabilities
  rekall-console/    the services only the console calls, one folder per domain: commands in, views out, no HTTP types
  rekall-http/       Axum REST routes for the UI, one folder per domain: controllers, request and response shapes and routes; `shared` holds the error body, request extractors and response helpers
  rekall-mcp/        MCP server: nine tools read, twenty-six write; a folder per domain holds its tools
  rekall-infra/      the implementations of core's ports, a folder per capability: the in-app terminal (`pty`), the chat session (`chat`) and the `session` host that routes between the two, the run queue's worker, the usage meter, the transcript reader, the Claude folder editor (`resources`), the Claude Code installer, the shell that runs a step's checks (`check`), the git worktrees of a task (`worktree`), the credential sessions (`connection`), the database registry (`bootstrap`), backups and restores, the restart handle, the release feed and the macOS update installer (`version`), the credential file and the OS credential store it replaced (`secret`), the connection probes, the pictures beside the database (`picture`), the Jira search, the task manager's REST calls and the runner that creates a new task's issue in it (`tracker`), the GitHub Advisory Database client; it serves no route
  rekall-app/        rekall-server: builds the infrastructure and injects it, mounts the HTTP and MCP routers, the local-access guard, serves the built frontend, embedded at compile time
  rekall-app/desktop the Tauri desktop app over the same server, in-process
  rekall-ui/         Vue 3 + Vite (built into rekall-ui/dist, embedded by rekall-app)
```

The console serves Vite's hashed files under `/assets/` with `public, max-age=31536000, immutable`.
It serves the HTML for client routes and every other static file with `no-cache`, so a reload can
pick up the current HTML and its new asset URLs.

**Task Properties shows what a session receives and what it generated.** The title header holds
the tag and skills. Prerequisites sit below the copyable task anchor in Properties. Context gives
the estimated handoff, ranks contributors and shows each share of the estimate. A fresh measurement
on the same task cues the changed figures and contributors. Loading a task and recovering from a
failed measurement establish a quiet baseline. Reduced motion applies the measurement immediately.
Generated so far shows session output and expands to its cumulative history in the rail.

The Principles contributor always keeps its own row. `GET /api/tasks/{task_id}/context-size` gives that
part one piece per set the project follows: its name, language and kind, the characters of its
principles, whether it loads and why (always, named by a step with its number and how many other steps
name it, named by the task, auto-commit off, or not named). The row draws what loads as a bar, General,
one piece per language with its loaded frameworks counted in and the project's own, with everything that
does not load as one hollow piece. Two lines under it give the piece under the pointer or the keyboard,
else what loads out of everything, and a disclosure lists every set. The console measures again when a
step names another set and on the `task-created` frame, which a set loaded on a task with no steps
publishes.

**A task's chat is one thread.** The console reads a task's conversation as one list built from
Rekall's own records (steps started, claimed, accepted and sent back, decisions, deviations, wrapup
versions, commits), the sessions the console has listed, and the words of the one chat session it
follows. Records survive a restart; the words do not, so a session that ended says its conversation
was not kept and nothing of it is stored. A terminal session contributes only its milestones and a key
that opens it. Under the thread, the composer writes to the live chat (a pending approval pauses the
field until it is answered), names the provider that would start when no session is live (the live
session's, else the one the plan gives the session holding the next open step, else the header's),
and offers only "Open terminal" for a terminal session. Tool work is one line in plain words that
opens to the calls and their diffs, and ends with a key that shows the session's whole chat inside the
pane. The task header keeps the session's model, effort, permission mode and connection controls
beside the provider and anchor. Context and cost wrap together when space runs out. Only a
project chat uses a separate column for session details, from 1060px of pane width.
The timeline and composer share a centered lane up to 62rem wide with a consistent timestamp edge. Prose
has a 68ch limit. The Plan rail folds to a strip below 60rem of pane width. Expanded
commands show their trimmed description or “Shell command” alongside the outcome. A chat on a
project alone keeps the plain conversation. The message field, Stop and Send start at 2rem high.
The field grows to eight lines, then scrolls. The actions stay on its bottom edge and move together
onto the next line when space runs out.

**The dock says what the work is doing and opens a peek of its thread.** A row below the page gives the
running count, command updates and live sessions one pill bar, 36px high, with a segment for each piece
and the same height for every one. The row takes no space when empty. Panels open above it. The dock holds one status per piece of
live work, ranked by what needs the person: an approval waiting,
a claimed step to review, a session that ended, one silent for five minutes, one working, one idle. As
many as the bar's measured width allows are segments of the same anatomy (provider with a state dot, task
code, a short state word, a tube with one segment per step, the step count), ordered as ranked and sliding
when the order changes; the first draws at most one amber key, Approve or Review, in place of its state
word, and a session has no question apart from an approval, so there is no Answer. `+N` counts the ones
that did not fit, and the status of the task whose full thread is on screen steps aside. Pressing any
segment opens the peek of that session over the page: the task title and newest line, a row of actions
(Full thread, Open task, Open terminal on a live terminal session, Close session), the newest lines of the
thread (milestones, words and the approval, never tool work), the field to answer and a key to the list of
every session. A plan session with open steps offers Start steps until it is given work. The button
shows Starting and is disabled while Rekall dispatches `/rk task:CODE` in the same session. The
server's dispatch confirmation removes the offer even if the checklist still shows the first step
as open. If dispatch fails, the console reports the error and the peek offers a retry. `+N`, that key
and a project session with no task open the list. The page
keeps its scroll and nothing locks; Escape and the close key return focus to the segment that opened the peek, a pointer press
elsewhere closes it without moving focus, and a keyboard action opens and closes it with no animation. The
approval card takes focus, not its Allow key, so an Enter cannot answer a command that was not read. A chat the
console does not follow is heard on its own event stream while its peek is open; one it follows is read from
the followed stream. A terminal session shows its milestones and a key that floats the terminal. A session on
no task has no thread, so its status opens the list. The bar folds at 56rem: the tubes leave, and the
mark, the code, the state, the count and the key stay.

**Run here on a chat shows Working at once.** A planning chat that Run here reuses keeps its `PLAN`
mode, so no step is `RUNNING` yet and the task is not at work. When the server accepts the launch on a
chat, the console marks that chat's quiet turn as working and remembers the chat's ID: the status
badge and the Run here key read Working before the event stream delivers the message. Approval, a
lost connection and the end of the session still outrank it. The conversation events then take over:
the turn finishing or the session ending clears it, and a refused launch never sets it. A chat that is
idle, or working on a planning message Run here did not send, leaves Run here available.

**A crate is a layer and a folder is a domain.** The layers are separate crates in one Cargo
workspace, so the dependency direction is enforced by the compiler, not by convention. Inside a
layer, the same domain names cut every crate (see Domains below), so the code of one domain is one
folder per crate. The chain:

1. `rekall-kernel` <- `rekall-store` <- `rekall-core` <- `rekall-console` <- `rekall-http`: each layer
   sees the ones before it, so `rekall-store` cannot see a route and `rekall-core` cannot see a
   console service.
2. `rekall-mcp` sits beside the console and sees `rekall-core` only.
3. `rekall-infra` sits beside them too: it sees `rekall-core` to implement its ports and nothing that
   serves HTTP, and `rekall-http` never sees it.
4. `rekall-app` sees everything: it builds the `rekall-infra` implementations, hands them to
   `rekall-http` in `ApiPorts`, and mounts both routers. The native dictation and speech bridges inject their ports directly into `rekall-console` services.
5. `rekall-diagram` and `rekall-export` depend on no Rekall crate. `rekall-export` takes markdown parts, the
   images of their diagrams and their pictures, and returns the bytes of a PDF or Word file; `rekall-console` calls
   it and nothing below `rekall-console` does.

`rekall-mcp` lists `rekall-kernel` and `rekall-core` and no other Rekall crate: no entity,
repository, console service or route is in its reach, and the few `rekall-store` enums its tools
read (`TaskKind`, `TaskStepState`, `WrapupAuthor`, `ExposureVerdict`, `AdvisorySeverity`) come
re-exported from the `rekall-core` domain that owns them. It and `rekall-http` are
independent consumers of the same services, which is what keeps the boundary structural rather
than accidental: `rekall-mcp` can reach `ContextService`, `TaskStepService` and `WrapupService`,
but no route, none of `CompanyService`, `ProjectService`, `TaskService` or `DocumentService` is among its dependencies.

### Layout inside a crate

The crates are the layers; inside one, the code is laid out the way a Java project is.

- **A folder per domain, one public type per file.** A folder is a package, and every layer crate cuts its code the same way (see Domains below): `rekall-core/src/note/`, `rekall-http/src/note/`, `rekall-store/src/note/`, `rekall-console/src/note/`, `rekall-mcp/src/note/`. A file holds one public type and is named after it: `NoteService` lives in `note/service/note_service.rs`, `CompanyResponse` in `catalog/response/company_response.rs`. Inside `rekall-http` a domain folder holds its controllers, request and response shapes and a `routes.rs` that merges its controllers, so `router.rs` only merges the domains. A service in `rekall-console` takes a command and returns a view, both in the same domain; the controller converts the request into the command and the view into the response (`From` impls in the request and response files).
- **Inside a domain, a folder per kind.** A domain folder that holds more than one kind of type puts each kind in a subfolder named after it, and keeps only `mod.rs` (and, in `rekall-http`, `routes.rs`) at its root. The kind comes from the file's suffix: `rekall-console` has `service/`, `command/`, `view/`, `rule/` and `support/` (the private helpers its services lean on, such as `Snapshot`); `rekall-http` has `controller/`, `request/` (queries and path parameters too), `response/` and `support/`; `rekall-core` has `service/`, `view/`, `event/` (`*_stream_event`), `port/` (a trait with its in-memory doubles), `rule/` and `model/` (the values its services and ports carry); `rekall-store` has `entity/` and `repository/`. A domain of one kind stays flat, and so do `rekall-mcp`, whose folders hold tools only, and `rekall-infra`, whose folders are capabilities. A kind's `mod.rs` declares its files `pub(super)`, and the domain's `mod.rs` re-exports the public types from them.
- **`mod.rs` and `lib.rs` hold no logic.** They declare the files and re-export the public types, so a caller writes `rekall_core::note::NoteService` and never the file's name. Moving a type between files changes no caller. The in-memory and scripted test doubles of `rekall-core`'s ports (`ScriptedCheckRunner`, `ScriptedWorktreeHost`, `ScriptedTaskTracker`, `InMemoryChatPipe`, `RecordingChatListener`, `InMemorySecretStore`, `InMemoryTerminalHost`) are compiled only for its own tests or with its `testing` feature, which the dev-dependencies of the crates whose tests use them turn on (`rekall-core` lists itself there, the one self-edge the crate-edge test allows, for its own integration tests). `ContextRenderer` is composed in `rekall-core/src/context/model/context_renderer.rs` and each section of the context is one file of `rekall-core/src/context/render/` that adds its `render_*` methods to it. A large service is split the same way, one file per job: `TaskStepService` keeps a step's lifecycle while `StepBindingService` (the session a step opens, the connection it reaches) and `StepPlacementService` (its canvas place and visit cap) write only those columns; the run queue's worker (`rekall-infra/src/queue/run_queue_worker/`) and `RunQueueService` (`run_queue_service/`) have a file per phase; `ContextService` (`rekall-core/src/context/service/context_service/`) has a file per kind of record, with the texts of the field lists in pure functions (`rekall-core/src/context/rule/record_fields.rs`); `Instance::build` calls the functions of `rekall-app/src/server/instance_parts.rs`. A domain named like its entity (`task`, `tag`, `wrapup`, `diagram` in `rekall-store`) re-exports that entity with a glob (`pub use entity::task::*`): a `pub use` of an item called `task` would clash with the module of that name.
- **Privacy is per file, so what a domain shares is `pub(in crate::<domain>)`.** Rust's privacy boundary is the module, which is the file, not the type. A helper two files of one domain use, such as `connection/rule/connection_rules.rs`, is `pub(in crate::connection)`, visible to that domain's kinds and nowhere else: Java's package-private. In a flat folder it is `pub(super)`.
- **Private helpers stay beside the one type that uses them.** A small private struct that only one file reads (`ScratchDir` beside `Database`, `Active` beside `Worker`) stays in that file. A private type that carries most of a module's logic gets a file of its own, visible as `pub(super)`: the run queue's `Worker` sits in `run_queue_worker.rs`, beside the `RunQueueRunner` handle that starts it.
- **A module of free functions is one file named for what it does.** `task/repository/task_repository.rs` is the task repository, `jstr.rs` the string helpers, `usage_ceiling.rs` the ceiling rule: Rust's counterpart of a class of static methods.
- **Tests live under `tests/`, split in two.** `tests/unit/` mirrors `src/`: the tests of `rekall-console/src/filesystem/service/directory_listing_service.rs` are `rekall-console/tests/unit/filesystem/service/directory_listing_service_tests.rs`, attached from the implementation with `#[cfg(test)] #[path = "../../../tests/unit/filesystem/service/directory_listing_service_tests.rs"] mod tests;`, so the file is still a child module of the code it tests and reads private items with `use super::*`. `tests/integration/` holds the integration and end-to-end suites, which see only the public API, with their `support/` helpers and fixtures. Cargo discovers only files directly in `tests/`, so it finds neither folder by itself: unit files are compiled through their `#[path]`, and every integration suite is declared as a `[[test]]` in its crate's `Cargo.toml`. A suite missing from that list never runs, and nothing warns about it. `autotests` stays on, since nothing sits in `tests/` itself for it to pick up. In `rekall-ui`, `tests/unit/support/offline.setup.ts` runs before every test file and leaves `fetch` pending, so a request a test does not fake never reaches the network or fails in the middle of another assertion.

Two things keep their shape on purpose. A SeaORM entity is one file with `Model`, `Relation` and the `Entity` and `ActiveModel` its derive generates: the derive requires them in one module, and the file is the entity, as a JPA entity is one class. The migrations are one file each, starting from `baseline.sql`, the schema as v0.2.x left it; a file once released is frozen history. In the desktop app, the modules holding `#[tauri::command]` functions are `pub`, because `generate_handler!` resolves each command's generated companion by path and a re-export does not carry it.

### Domains

A domain is the unit a change lands in. The same name cuts every layer, so the code of one domain
is found by opening one folder per crate:

| Domain | Holds |
|---|---|
| `catalog` | companies and projects with their logos and icons; in `rekall-console`, `rekall-http` and the UI also the tasks |
| `component`, `section` | a project's components and its titled pages, kept in titled contexts (`section_context`; every page is in one, the migration put the pages that existed in a context called General, and a page written with no context goes in the project's first). A page holds its **Where to find it** entries (`section_coordinate`: a name, a URL, command or path, an environment, a note, optionally a connection of the project and the task that added it): `coordinate_rules` in `rekall-core` is what every writer holds to (name plus environment unique per project ignoring case, a connection the project binds, and no credential in an address), `CoordinateService` (`rekall-console`) writes them, `rekall_read_sections` ends a page with them and an export prints them as a table. The console arranges them in one call (`SectionLayoutService`, a whole arrangement that names every context and page once, applied by `placement_rules` in `rekall-core`) and adds, renames and deletes contexts (`SectionContextService`, a context is deleted only when empty); a session restructures them only by proposing changes (`/rk project:<label> consolidate`, terminal mode `CONSOLIDATE`, domain `knowledge`); a page names another as `[[page:Title]]`, by title, so a move never breaks it, and in a task's wrapup a title only a waiting change would add opens that proposal; a component has a short `summary`, which every context carries, and a structured `description`, a markdown page a session reads with `rekall_read_components`; `ProjectComponentService` (`rekall-core`) writes what a session sends, behind the gate of domain `knowledge`, and a scan is a session (`/rk project:<label> components`, terminal mode `SCAN_COMPONENTS`) that reads the folder and calls `rekall_component` for each part |
| `knowledge` | the changes proposed to a project's knowledge base (`knowledge_change`: one add, rewrite or removal of a page, entry, blueprint or component, with the record as it was and as proposed, a reason, its source tasks and `PENDING`, `ACCEPTED` or `REJECTED`; one waits per record) and the tasks read into it (`knowledge_coverage`). `KnowledgeSourceService` (`rekall-core`, read only, `rekall_read_knowledge`) hands a writer a task's record (every step's detail, finished ones too, narrowed to one step when asked) beside the pages, entries and component names the project holds and the changes waiting. `KnowledgeProposalService` (`rekall-core`) records what a session sends through `rekall_propose_knowledge`, holding it to the rules of the real writers, and writes neither a page nor any other record of the knowledge base; a call with `restructure` gives every change it records one `run_id`. A person applies a restructure whole (`KnowledgeDecisionService::accept_run`), and what it applied is on trial (`KnowledgeChangeStatus::OnTrial`) until `KnowledgeTrialService` (`rekall-console`) keeps it, reverts it or applies a reverted change again. A revert restores the version the change replaced (or deletes what an add created) and takes with it the later changes of the run on the same record (`trial_rules`); a record replaced again by a restore or by a change outside the run refuses it, and every revert keeps the text it replaces as a version. `SessionKnowledgeWriteService` (`rekall-core`) is the gate of a session's direct writes, `rekall_project_section` and `rekall_component`: on a project with `review_session_writes` on (off by default, migration `105-project-review-session-writes`) the write becomes a pending change (reason `Written by a session with <tool>.`, a new component included) and no record changes; otherwise it lands through the section or component service. While a project proposes knowledge (`project.knowledge_proposals`, on by default, migration `104-project-knowledge-proposals`) its context carries a `knowledge` field reminding sessions to capture principles, behaviour and high-level design rather than low-level code details, and a session ending its work proposes what it adds, or every lasting concept of the task when it finishes it, before the wrapup that names those pages (§4.1); `/rk task:<code> [step:<n>] enrich` (terminal mode `ENRICH`, which works no step) asks for it on any task. How knowledge is written is `.claude/rk/knowledge.md`, mirrored in short by `knowledge!()` in `rekall-mcp/src/texts.rs` (on `PROPOSE_KNOWLEDGE`, `PROJECT_SECTION` and `PROPOSE_PAGE_DISCUSSION`) and reinforced by the distillation preamble in `task_sources_text.rs`; `/rk project:<label> consolidate` (terminal mode `CONSOLIDATE`) also rewrites implementation-heavy pages into functional principles and behaviour, splits a page that mixes concepts and rewrites one that is hard to read, alongside merges, moves and removals. A project's scan (`coverage_rules` in `rekall-core`) counts its executed tasks (done, or with a wrapup, or with a claimed or done step) and the due ones (never read, or whose wrapup was rewritten since): `rekall_read_knowledge` on a project lists the next five, oldest first, `GET /api/projects/{id}/knowledge/coverage` answers the counts (`KnowledgeCoverageService`, `rekall-console`) and `/rk project:<label> harvest` (terminal mode `HARVEST`) reads them in batches, marking each batch read. A person decides in `rekall-console`: `KnowledgeChangeService` lists a project's waiting and decided changes (a waiting one is out of date once its record is no longer as it was, and an entry is held back while its new page waits or after it was rejected) and `KnowledgeDecisionService` accepts one or all, writing through the services of the records (pages before entries, removals last, all or nothing) and rejects. Before an accepted change, a session's direct write or a restore replaces a page (title, text, entries), a component or the blueprint, that state is kept as a version (`knowledge_version`, five per record; a person's own saves keep none and a person's delete takes the history); `KnowledgeVersionService` lists and restores them, bringing a removed page or component back under its id `KnowledgePageDiscussionService` reads one saved section or standalone waiting page add or rewrite. A session is opened on it by terminal mode `DISCUSS_PAGE` (`TerminalMode::DiscussPage { target }`, a project's session with no task or worktree): `TerminalService` reads the target first and passes its 404 or 409 through, the first line is `/rk project:<label> discuss page:<id>` or `change:<id>`, `TerminalView.discussion` carries the target, and the session managers type nothing into a live session already on that target and refuse any other subject or mode while one is open. Its revision token binds the selected record, proposal contents and live page baseline. Submitting checks the revision in the write transaction and records a waiting rewrite or updates the selected proposal body and reason under the same change ID. The existing Knowledge review applies accepted proposals. In the console the discussion is a pane of the Knowledge tab (`useKnowledgeDiscussion`, `KnowledgeDiscussion`): its session is kept in `?session=` like the other project sessions, `sessionHomeLocation` returns it to its page or change, and its review link is the waiting change found in the changes store, so the stream that refreshes Changes also refreshes it. |
| `adherence` | how closely the work followed the plan: steps accepted at the first pass, steps sent back, deviations and flow visits against their budget, per task and per project; read-only, console and HTTP only |
| `check` | the commands a person sets to pass before a claim is accepted, for a whole project or one step, and what each run found; the console writes them, no session can |
| `decision` | what a person and a session settle about a task before it runs, one record per question: a key, its options, the answer (a changed answer keeps the one it replaced), details added later, the conversation lines behind it, optionally one step; `DecisionService` in `rekall-core` is what every writer calls (a session through `rekall_decision` in `rekall-mcp`, a person editing, adding or removing one by hand through `TaskDecisionService` in `rekall-console`, whose records the context marks as edited by you), the context carries the records in a `<decisions>` block and the task's decisions come before each step's |
| `deviation` | where a task's work departed from its plan, one record per task and step and apart from its notes: a session writes it (`rekall_deviation`, in `rekall-core` and `rekall-mcp`), the console only reads it, and the context carries it in a `<deviations>` block |
| `export` | a project's exports as one PDF or Word file: the row that records each (`project_export`, done or failed with the kind of error) and the file's bytes in a table of its own (`project_export_file`), kept until deleted; `ProjectExportService` (`rekall-console`) asks `PictureService` for the pictures of what is ticked, writes the file with `DocxWriter` or `PdfWriter` from `rekall-export`, records a failed write as a `FAILED` row with its kind (`RENDER` or `STORAGE`) and refuses an invalid request without recording it, lists, serves the file, deletes one and clears a company's, a project's or the failed ones |
| `feedback` | a task's revisions of its description: the text before and after a saved change, with a target of `AUTO`, `IMPLEMENTATION` or `PLAN` (migration `113-automatic-revision`), each `PENDING` while it waits, `RUNNING` once Run revision took it into a numbered pass, `APPLIED` when a session replies; a session answers open revisions with `FeedbackService::reply` (`rekall-core`), which also gives unanswered running ones back when its session ends, and the context carries the thread in a `<thread>` block; the console's `FeedbackService` (`rekall-console`) records every saved change of an evaluated task's description as a revision, sets a waiting revision’s target with `PATCH /api/feedback/{id}`, starts a pass with `POST /api/tasks/{id}/feedback/passes` (refused while a pass runs) and discards a waiting one; a revision is never typed apart from the description |
| `dependency` | a task that waits for another task of its project to be accepted: the pair, the cycle rule, and what a task still waits for as the run queue and the context read it; the console writes the pairs, no session can |
| `connection` | the GitLab instances, GitHub servers, Kubernetes clusters, Jira sites, Confluence sites and Grafana instances projects reach, the companies each is shared with, the projects that bind each, the log of every credential a terminal asked for, the Jira issues a project imports as tasks, the Confluence space a project's description, blueprint and sections are filled from (`ConfluenceSpaces`, the port, `ConfluenceSpaceService` in `rekall-console`, which groups the pages by concept in `confluence_grouping_rules`), the Jira project, Confluence space or GitLab group or project a binding's target is checked against and suggested from (`ConnectionTargetService`, and `GitlabTargetService` over the `GitlabNamespaces` port, implemented by `HttpGitlabNamespaces` in `rekall-infra/src/tracker/`), the task manager a project writes its tasks to (`TaskTracker`, the port, and `TaskTrackerService` in `rekall-core`), the pictures sent there with a task's text (`TrackerPictureService`, §4.7), and the pull request or merge request of a task's branch on that task manager (`PullRequestHost`, the port, with `GithubPullRequestHost`, `GitlabPullRequestHost` and `ConnectionPullRequestHost`, which picks one by the connection's kind, in `rekall-infra/src/tracker/`) |
| `task` | the task row, and in `rekall-core` and `rekall-mcp` a session creating one, filing it under an epic or replacing its description; the console's task service is in `catalog` |
| `step`, `flow` | the checklist, and the routes and visits that turn it into a flow |
| `graph` | a project's deployment graphs and laying one on a task; console-only, so it has no folder in `rekall-core` |
| `note` | documents, each owned by one task and deleted with it, and how they load (in full or by reference) |
| `wrapup`, `review`, `timeentry` | the wrapup, the review line, logged time. In Review, `TaskStepService` and `TaskReviewService` accept, send back and undo against the saved revision. Undo restores the claim timestamp and removes the send-back pass or task feedback. Review decisions are console actions. |
| `picture` | the pictures a markdown text shows, kept as files in `images/` beside the database (D11): `PicturePath` and the `PictureStore` port in `rekall-core`, the `PictureReference` rule that finds them in a markdown text, `PictureService` in `rekall-console`, which names the folder after the owner (a task, a project's blueprint, a page or a component), judges the format by the content and turns a picture into the PNG an export prints, `PictureCleanupService` beside it, which deletes the pictures no text shows (§4.7), and `FolderPictureStore` in `rekall-infra`. Called `picture` so no module shadows the `image` crate; no table behind it: its folder in `rekall-store` holds only the queries that read every text column (`picture_text`) |
| `preview` | static mockup review for an opted-in task: `PreviewService` checks the task and project, and the `PreviewHost` port prepares, publishes and stops snapshots. `MockupReviewService` persists per-task review state (`mockup_review`, `WAITING` or `APPROVED`) so published mockups hold session claims and non-review step starts while `live_preview` is on, and `ContextService` renders `<mockup>` in task context. `LocalPreviewHost` serves snapshots on an ephemeral loopback listener, dispatches element comments to the task's active Chat or Terminal (appending each accepted comment to `comments.md`), handles browser **OK** approvals (`POST /__rekall_preview/approve`, exporting the published snapshot and `comments.md` to `approved/`, recording `APPROVED`, notifying any live session and stopping the listener), and announces changes using `preview-session`. The console reads and stops publications through REST. |
| `principle` | a rule on how code is written (`principle`), owned by a shared set (`principle_set`) or by one project, never both, and filed under one topic (`principle_topic`); one set is General, for rules that hold in any language; any other set with no parent is a language and one with a parent is a framework of that language; a project adopts whole sets (`project_principle_set`), leaves single principles of them out (`project_principle_exclusion`) or picks single principles (`project_principle`). Stored in `rekall-store`, with a title of at most 200 characters and a text of at most 20,000, the length a context shows whole, and on a language or a framework the file patterns and package names it is recognised by (§4.8). In `rekall-core`, `sets_holding` says which sets a file belongs to, `ProjectPrincipleService` reads the ones that apply to a project (§5), `PrincipleLibraryService` answers `rekall_read_principles` and `PrincipleAuthoringService` writes one for `rekall_principle`; in `rekall-console`, `PrincipleSetService`, `PrincipleTopicService`, `PrincipleService` and `PrincipleAdoptionService` are what a person writes through, and alone delete or choose; `PrincipleExportService` writes what a project follows as one file, typed as `PrincipleFile`, and `PrincipleImportService` previews such a file and imports it into another project, through the services above (§4.8) |
| `profile` | the one developer profile (`developer_profile`, a single row absent until first saved): who reads what sessions write for a developer, rendered as `<developer>` at the top of every context; Settings writes it, no session can |
| `commit`, `diagram`, `token`, `search`, `context` | logged commits and what they and the working tree changed, stored diagrams and how far the code they cite drifted since the commit they were written at (`DiagramDriftService` reads `git diff -U0` against the working tree through `GitRepositoryInspector`), token usage, search (task descriptions, steps, wrapups, notes, knowledge pages and Where to find it entries; no table of its own), context assembly and its size. `TaskChangesService` keeps up to sixteen task-scoped Changes snapshots for five minutes. The file index carries metadata from capped patches, and hunk reads parse the selected file spans from the same captured patches. |
| `context_fill` | the last share of its context window a chat held at the end of a turn, per task and per step (`ContextFillService`, the only writer of `context_fill`; the console reads it with `GET /api/context-fill?taskId=`, which answers an empty list for a task with none) |
| `quick` | the quick task: a task started from one line of text with its session opened at once, accepted without a review when Claude's wrapup lands; console and HTTP only, the acceptance itself is in `review` and `wrapup` |
| `skill`, `tag`, `queue`, `claude` | skill assignments, tags, the run queue, what a session launch needs and the model catalog of the installed Claude Code |
| `codex` | the Codex CLI port for the model catalog, account limits and Rekall setup. The console calls it through its service and HTTP routes. Infrastructure runs the CLI and its App Server. The header draws each installed provider reading with the same account usage meter. |
| `antigravity` | the Antigravity CLI (`agy`) port for the model catalog, account quota buckets and Rekall setup (`~/.gemini/config/mcp_config.json` and the `/rekall` skill). The console calls it through its service and HTTP routes. Infrastructure runs `agy` for models, usage and terminals, and `agy acp` over stdio for Chat sessions. |
| `chat` | the shared conversation and approval events (`ChatEvent`) and ports (`ChatPipe`, `ChatListener`) in `rekall-core`. In `rekall-infra`, `StreamParser` reads Claude Code’s stream JSON, `CodexChat` uses the Codex app-server transport over stdio, and `AntigravityChat` uses `agy acp` over stdio. Each maps tool approvals to the same permission events and sends the provider's reply. `ChatSessionManager` keeps their event journal and session lifecycle, and `SessionHosts` routes openings to Chat or Terminal. The `chat` service and routes handle input and event replay. An event stream sends what its reader has not seen, one frame `replayed`, then every new event, so the console can tell an answer given before from a new one. The `terminal` routes open, list and close either kind. Each chat session also tracks what it is doing (`ChatSessionState`: working, waiting for an approval, idle, ended, decided by `next_state` from the events it publishes and its pending approvals) and announces every change as a `chat-session` frame (`ChatSessionStreamEvent`: terminal, task, project, state, whether an approval waits; never any text of the conversation), so the console hears sessions it does not follow. The same state is `chatState` on the terminal list, `null` for a terminal. The console builds a task's thread from these frames, its own records and the followed chat's words; the words are never stored. |
| `backup`, `settings`, `version` | the backups of the open database and restoring one, the registered database folders and the restart onto another, the update check; no table behind them, so no folder in `rekall-store` |
| `guard` | shared rules for the Claude Code, Codex and Antigravity hooks. They refuse manual Git and credential access and remind a session once to claim its own running step. The guard port manages each provider’s hook entries (`~/.claude/settings.json`, `~/.codex/hooks.json`, `~/.gemini/config/hooks.json`) and reports Codex trust. |
| `worktree` | a project's second working folder on a branch of its own, one per task, started from and merged into the project's main branch: the port `WorktreeHost`, the names and the safety rules of `WorktreeLayout`, the porcelain listing and the reclaiming of worktrees a crash left; `rekall-infra` runs git; for a project with `pull_request_flow` on, `PullRequestFlowService` guards the switch and `TaskPullRequestService` pushes the branch (`WorktreeHost::push_branch`), opens the request through `PullRequestHost` and, on acceptance, pushes what `origin` still lacks and merges it, then closes the issue and deletes the remote branch, and records delivery progress and failures on `task_pull_request`; `TaskWorktreeService::requires_branch` decides which tasks live on a branch (a project with a folder and a task manager, never a quick task) and every session that works one, whether the run queue, `TerminalService` or `TaskBranchService::start` (for the desktop's external terminal) makes it first; a merged task is closed with `close_merged`. Claim and wrapup transactions stage delivery after auto-commit. The cleaner retries unpublished revisions, accepted requests of tasks not done, and any accepted branch waiting for a clean worktree. The task retains its last work provider for conflict resolution. |
| `inventory` | what each project is built from: its dependencies at the version each resolves to |
| `terminal`, `filesystem`, `stream` | the in-app terminals, the folder listing behind the path picker, the event stream the console listens to (`StepEventStream`: a frame `open` with `ready` when it connects, one named frame per committed change, and a frame `resync` with `steps` when the console fell behind the bus and lost frames, so it rereads the checklists). The console's `Bootstrap.vue` owns that recovery: once the first load is done it rereads `GET /api/steps` when the stream is already open, on each `open` frame with `ready` (the browser's own open event carries no data and is ignored) and on each `resync` frame with `steps`, in one read at a time with one more read if another signal came during it. Rows of a task changed by a newer frame or a successful write while the read ran are kept, a failed read leaves the checklists as they were, and a focus refresh takes the same path. The stored task Status is never rewritten from the steps; console and HTTP only |
| `vulnerability` | the advisories, the projects they reach, the scan that finds them and what it looks for, a session's verdict and the fix task |
| `tracker` | the issue a task was written to in its project's task manager, why the last write failed, and the pictures already uploaded there (`tracker_picture`): the console creates it for a task imported with its issue, `rekall-core`'s `TaskTrackerService` keeps it on every write, with a fingerprint of the content written, and removes the issue when `TaskDeletedEvent` says its task was deleted (`rekall-store` only) |
| `workingset` | the tasks a person keeps open, in the order they were opened, and the place last seen in each project; saved on the server and read by the console's two-level bar. Only a person opening or closing a task changes it: no session, queue or review does |
| `telemetry` | where Claude Code's OpenTelemetry traces are sent (a self-hosted Langfuse), and the variables a terminal's `claude` starts with when they are on |
| `voice` | on-device dictation and speech in the Mac desktop app. Each half is a port in `rekall-core`, a thin service in `rekall-console` and an Apple adapter in `rekall-infra`, which links Swift into the desktop process and which `rekall-app` injects into the Tauri window. There is no HTTP or MCP interface and no audio persistence. **Dictation** (`VoiceTranscriber`, `VoiceService`) runs on compatible Macs with macOS 27 or later and feeds continuous microphone audio through `SpeechAnalyzer` and `SpeechTranscriber`. It checks the selected locale (`it-IT` or `en-US`) and installs the Apple asset when needed. Tauri sends provisional text and final segments through an ordered channel. The console keeps provisional text in the header preview, inserts final segments into the focused field and keeps the field selected at **Stop** for the last results. A run from the header starts in the language of the project on screen (the project of the open task, or the project page or summary), else in the application's, and a run of **Talk** in the language of its session's project, and keeps it until **Stop**, wherever the person goes. The header microphone names that language with `IT` or `EN`, at rest and while listening, and its tooltip says whether the project sets it. A run can be started with a destination, a name and a function that takes each final segment: the header then names it and draws no provisional text, which the destination shows itself. One run exists at a time. The native session drains buffered audio on **Stop** and cancels on page reload. Words arrive up to a second after they are said, so a run also reports the sound itself. The microphone's tap measures the loudness of each buffer against a noise floor that follows a quieter room at once and a louder one slowly. The floor never goes below -60 dBFS, or a microphone that starts with no signal would take the room for a voice. `Speaking` follows 80 ms of a sound that stands out and `Quiet` follows 250 ms without one. The console subtracts those 250 ms to know when the sound ended, so the two numbers change together. Apple's `SpeechDetector` reported nothing beside a transcriber and is not used. Nothing forces the words to settle: finalizing the analyzer during a run ruins the next sentence, and they settle by themselves about a second after the last one. The page can rest the microphone (`restVoice`) from the moment a run starts. The tap then drops its buffers before the recognizer and the measurement, so nothing is written and nobody counts as speaking, while the run and its clock go on. Words that have not settled when a rest begins settle after it. The existing macOS bundle declares the microphone purpose and signs with the audio-input entitlement. **Speech** (`VoiceSpeaker`, `SpeechService`) runs on every Mac the app supports and reads one sentence at a time with a voice of macOS (`AVSpeechSynthesizer`). It offers the voices of the exact locale, best quality first and then by name, without the novelty and the old robotic ones. A sentence whose voice was removed, or was never chosen, is read with the first voice offered. Sentences wait in the adapter's own queue and macOS holds only the one being read: when macOS holds several and is silenced before the first one starts, it still reads the last. Each sentence ends once, with `Finished`, `Silenced` or `Failed`, and that event frees its listener. A page reload silences the voice. The page reaches it as `speechVoices`, `speak`, `silence` and `openVoiceSettings`, which takes no address so that the page cannot choose what is opened. **Settings → Talk and dictation** is listed where the Mac can dictate or speak (`canDictateOrSpeak`) and shows only the choices that Mac can follow. The browser storage of the machine keeps them, through `voice-storage.ts`: `rekall.voice.language`; `rekall.voice.autoSend` (`on`, `off`) and `rekall.voice.pause` (1 to 5 seconds) for sending after a pause; `rekall.voice.readAloud` (`on`, `off`), `rekall.voice.speed` (0.8 to 1.5) and one voice id for each language, `rekall.voice.speaker.it-IT` and `rekall.voice.speaker.en-US`, for reading the answer. A project keeps its own value of any of them in the same storage, under that key plus `.project.<projectId>`: each setting is read from the project, else from the application, else from its default, and a project's `off` wins over an application `on`. **Project Settings → Talk and dictation** (`/projects/:id/settings/talk`, listed under the same condition) writes them, and its **Default** choice removes the project's key. A stored value that is not one of the choices reads as not set; the defaults are English, both options off, 2 seconds, normal speed and the first voice offered. The page reads the voices again when the window gets the focus back, which is how a downloaded one appears. The console speaks through one store, `reader.store.ts`, which holds the one reading going on: the sample of Settings or an answer of a talk. It rests the microphone before the first sentence and gives it back 300 ms after the last, so that dictation writes down neither the voice nor its echo. A sentence that fails, does not start within 5 seconds or does not end within 60 ends the reading, and its reason is kept to be shown. |

`diagram` also has `rekall-diagram`, the one domain with a crate of its own, because the format
depends on nothing of Rekall's. A domain gets a crate only on that condition.

In `rekall-store` a domain folder holds each entity under `entity/` (`step/entity/task_step.rs`)
and the queries over its table under `repository/` (`step/repository/task_step_repository.rs`). A
domain with a single entity named like itself (`task`, `tag`, `wrapup`, `diagram`) keeps the entity
as one flat file at the crate root, since a folder holding only that entity would repeat the name;
that file declares its queries, which sit in `task/task_repository.rs`.

Entity modules keep their flat path at the crate root (`rekall_store::task_step`), and the
`repository` module re-exports each query module under its table's name
(`rekall_store::repository::task_step`, which callers alias as `repo`): the folder is where the file
lives and the re-export is how a caller names it, so a move between folders changes no caller.

**Allowed edges.** Two suites in `rekall-app/tests/integration/` read every crate's manifest and
sources. `crate_edges.rs` fails on a `Cargo.toml` that lists a Rekall crate it is not allowed to, in
any dependency section (dev and target-specific ones included), and on a workspace member missing
from its table:

| Crate | May depend on |
|---|---|
| `rekall-kernel` | nothing |
| `rekall-diagram` | nothing |
| `rekall-export` | nothing |
| `rekall-store` | `rekall-kernel` |
| `rekall-core` | `rekall-diagram`, `rekall-kernel`, `rekall-store` |
| `rekall-console` | `rekall-core`, `rekall-export`, `rekall-kernel`, `rekall-store` |
| `rekall-http` | `rekall-console`, `rekall-core`, `rekall-diagram`, `rekall-kernel`, `rekall-store` |
| `rekall-mcp` | `rekall-core`, `rekall-kernel` |
| `rekall-infra` | `rekall-core`, `rekall-diagram`, `rekall-kernel`, `rekall-store` |
| `rekall-app` | `rekall-core`, `rekall-http`, `rekall-infra`, `rekall-kernel`, `rekall-mcp`, `rekall-store` |
| `rekall-app/desktop` | `rekall-app`, `rekall-infra` |

`domain_edges.rs` fails on a domain that names another one it is not listed for, wherever the path
points: into its own crate or into another Rekall crate's domain (`rekall_store::task` in a `note`
file is `note -> task`). It also fails on a domain missing from its crate's table, on a listed use
no code makes, and on domains of one crate whose own code forms a loop of any length;
`rekall-store` is exempt from that last rule, because SeaORM declares a relation from both ends. A
dash means the crate has no such domain:

| Domain | `rekall-store` | `rekall-core` | `rekall-console` | `rekall-http` | `rekall-mcp` |
|---|---|---|---|---|---|
| `adherence` | - | - | `deviation`, `flow`, `step`, `task` | nothing | - |
| `antigravity` | - | nothing | nothing | nothing | - |
| `backup` | - | nothing | nothing | nothing | - |
| `catalog` | `task` | - | `commit`, `feedback`, `note`, `review`, `step`, `tag`, `task`, `timeentry`, `tracker`, `workingset`, `worktree`, `wrapup` | `step` | - |
| `check` | `catalog`, `step`, `task` | nothing | nothing | nothing | nothing |
| `chat` | - | `claude` | `claude` | nothing | - |
| `claude` | - | `catalog`, `connection`, `flow`, `knowledge`, `step`, `task` | nothing | `skill` | - |
| `codex` | - | nothing | nothing | nothing | - |
| `commit` | `component`, `step`, `task` | `catalog`, `component`, `flow`, `principle`, `step`, `task` | - | nothing | nothing |
| `component` | `catalog`, `knowledge` | `catalog`, `connection`, `task` | nothing | nothing | `context`, `knowledge` |
| `connection` | `catalog`, `task` | `picture`, `task`, `tracker` | `catalog`, `commit`, `component`, `section`, `task`, `worktree` | `catalog`, `section` | - |
| `context` | - | `catalog`, `commit`, `component`, `connection`, `decision`, `dependency`, `deviation`, `diagram`, `feedback`, `note`, `picture`, `preview`, `principle`, `profile`, `step`, `tag`, `task`, `wrapup` | - | nothing | nothing |
| `context_fill` | `step`, `task` | `chat` | - | nothing | - |
| `decision` | `task` | `deviation`, `step` | `context`, `deviation`, `step` | nothing | nothing |
| `dependency` | `task` | `claude` | `queue`, `task` | nothing | - |
| `deviation` | `task` | `step` | nothing | nothing | nothing |
| `diagram` | `catalog`, `task` | `catalog`, `commit`, `task` | nothing | nothing | nothing |
| `export` | `catalog` | - | `catalog`, `component`, `picture`, `section` | nothing | - |
| `feedback` | `task` | nothing | `task` | nothing | nothing |
| `filesystem` | - | - | nothing | nothing | - |
| `flow` | `step`, `task` | `step` | - | `step` | `step` |
| `graph` | `catalog`, `flow`, `step` | - | `catalog`, `flow`, `step`, `task` | `step` | - |
| `guard` | - | nothing | `catalog`, `claude`, `task`, `worktree` | nothing | - |
| `inventory` | `catalog` | `catalog` | - | nothing | `vulnerability` |
| `knowledge` | `catalog`, `task` | `catalog`, `component`, `connection`, `decision`, `deviation`, `note`, `section`, `step`, `task`, `wrapup` | `catalog`, `component`, `section` | nothing | `context`, `section` |
| `note` | `task` | `task` | nothing | nothing | nothing |
| `picture` | nothing | nothing | nothing | nothing | - |
| `preview` | `step`, `task` | `task` | nothing | nothing | nothing |
| `principle` | `catalog`, `step`, `task` | nothing | `catalog` | nothing | `step`, `task` |
| `profile` | nothing | nothing | - | nothing | - |
| `queue` | `task` | `antigravity`, `catalog`, `claude`, `codex`, `dependency`, `task` | `claude` | nothing | - |
| `quick` | - | - | `catalog`, `claude`, `terminal` | `catalog`, `claude` | - |
| `review` | - | `step`, `task`, `timeentry` | - | - | - |
| `search` | - | `catalog`, `section`, `task` | - | nothing | nothing |
| `section` | `catalog`, `connection`, `knowledge`, `task` | `catalog`, `note` | nothing | nothing | `context`, `knowledge`, `note` |
| `settings` | - | nothing | nothing | nothing | - |
| `skill` | `step`, `tag`, `task` | `claude` | nothing | nothing | - |
| `step` | `task` | `flow`, `preview`, `principle`, `task`, `timeentry` | - | nothing | `check`, `commit`, `context`, `flow` |
| `stream` | - | - | - | nothing | - |
| `tag` | `task` | - | nothing | nothing | - |
| `task` | `catalog`, `note`, `step`, `tag`, `wrapup` | `flow`, `step` | - | - | `flow` |
| `telemetry` | nothing | `claude`, `connection` | - | nothing | - |
| `terminal` | - | - | `claude`, `knowledge`, `worktree` | `claude`, `diagram`, `knowledge`, `vulnerability` | - |
| `timeentry` | `task` | `catalog`, `task` | - | nothing | - |
| `token` | `step`, `task` | nothing | - | nothing | - |
| `tracker` | `task` | - | - | - | - |
| `version` | - | nothing | nothing | nothing | - |
| `voice` | - | nothing | nothing | - | - |
| `vulnerability` | `catalog`, `task` | `catalog`, `commit`, `connection`, `inventory` | `catalog`, `step`, `task` | `catalog` | nothing |
| `workingset` | `catalog`, `task` | - | nothing | nothing | - |
| `worktree` | - | `claude`, `commit`, `connection`, `task`, `tracker` | nothing | nothing | - |
| `wrapup` | `task` | `catalog`, `commit`, `preview`, `review`, `task` | - | nothing | `check`, `commit` |

Each crate's foundations are modules every domain may use and are no domain: `ctx`, `events`,
`file_list`, `load`, `project_ref`, `services`, `text_rule` and `tx` in `rekall-core`; `constraints`, `enums`, `prelude`,
`slug`, `stamped` and `task_key` in `rekall-store`, with `database`, `migration`, `query_support`,
`stamped_update` and `repository`, whose re-exports the test reads back to their domains; `shared` in `rekall-console`; `api_ports`, `api_state`, `router` and `shared` in `rekall-http`; `controller`, `protocol`, `texts`,
`tool` and `tool_registry` in `rekall-mcp`. A new edge is a design decision: change the table and
the test together, or change the code.

**Console edges.** `rekall-ui/tests/unit/architecture.spec.ts` reads every import under
`rekall-ui/src`, dynamic ones included and type-only ones ignored, and holds three rules:

| Rule | Fails when |
|---|---|
| Pure code stays pure | a feature's `model`, `lib` or `api` imports a `store`, `composables` or `components` folder, or a `model` imports a `lib` or an `api` |
| Shared code knows only models | `common`, `components/ui` or `src/model` imports anything of a feature but its `model` |
| No new mutual pairs | two features import each other, imports of a `model` aside |

The last two carry a list of known exceptions in the test. It fails on a violation that is not
listed and on an entry that no longer happens, so the lists only shrink. The router, the stores,
`src/composables`, `components/shell`, `components/console`, `App.vue` and `Bootstrap.vue` put
features together and are outside the second rule.

**Talk.** `talk` exists only in the console: no crate folder, no route, nothing stored. A talk is about
a subject, a task or a project's whole knowledge base (`TalkSubject`), and opens or joins the live chat of
that subject: `DISCUSS` on the task, `DISCUSS_KNOWLEDGE` on the project. It sends plain text over the
chat's own route. The panel takes every voice setting from the project of its session, whatever screen is on display: the
language it listens and reads in, sending after a pause, reading aloud, the voice and the speed. The
microphone key names that language. The read-aloud key changes the project's value when the project has its
own, else the application's, and a settings link leads to the project's pane when the project sets what the
link is about. Each subject keeps its own draft, a list of passages, each with the screen it was said on
(named by the history's `namePlace`), its address and anchor, and what was pointed at.
`lib/talk-message.ts` writes the draft as a `[Talk]` message and reads it back for the panel.
`.claude/rk/discussing.md` tells the session how to read it, so the two change together. While answers are
read aloud, a line under the mark names the language the answer is heard in (`Aloud: English`). The session
then answers in that language, opens with two or three short sentences, and puts the rest below a line of
`---`, where the voice stops.

**Sending after a pause.** With the option on, the panel sends the draft by itself. `lib/turn.ts` is a
pure function from the facts (what was heard and when, whether words are still dotted, what holds the
message) to a phase and the moment it may change. `useAutoSend` gathers the facts, owns the one timer
and sends. The pause counts from the end of the sound (`quietSince`), since words arrive up to a second
after they are said, with two exceptions. Sounds that bring no new word for 3 seconds, such as a fan,
count as quiet, and words too faint to be reported as a sound count from their own arrival. When the
pause is over and words are still dotted, the message waits for them to settle, and so does **Send**,
for up to 1.5 seconds.

A message is **held** when the person presses Wait, edits, removes, types, points or turns the microphone
on or off, when a send fails, and when the draft was there before the panel opened. It then leaves with
**Send**, or after the person says a new word. A new sound is not enough: the microphone reports only
loudness, so a door, or the click on Wait itself, would send what the person asked to keep. It is
**postponed** while the session takes no messages, a dialog is open or the microphone rests, and the pause
then starts again from the beginning.

**Reading the answer.** With the option on, `useSpokenAnswers` reads the answers that arrive after the panel
opened, or after the option was turned on, one sentence at a time. An event carries no time, so the frame
`replayed` of the chat stream tells which answers are old. `spoken-sentences.ts`, in `voice`, turns an
answer into sentences. It reads paragraphs, headings, list items and quotes, a link by its text and a
reference by its name. It leaves out code blocks, tables, images, HTML and bare addresses, and stops at the
first `---`. While the answer is arriving it holds back the last sentence, which may still grow, so a
sentence once returned never changes.

The voice starts when nobody is speaking, no word is on its way (`useHeard`) and no pause is running. A held
message does not stop it. A request for approval is announced once, after the sentence being read. **Cut
in**, **Stop**, a turn stopped from anywhere else and a voice that fails all give up what the session says
until the person's next message. After **Cut in**, a request that was not announced yet waits until the
person has spoken. When the next sentence takes more than 2 seconds to arrive, the reading ends and the
microphone listens meanwhile.

`useSpokenHighlight` lights the sentence with the CSS Custom Highlight API: a range over the text that the
markdown editor drew, so the answer itself is never touched. The editor rebuilds its lines while text
arrives, so the range is found again at every redraw, by looking for the sentences of the answer in their
order and without their spaces. While the voice reads, `useSpokenView` keeps that sentence in view instead
of following the end, until the person scrolls. The view then stays where the voice left it until the next
message.

Three discussions hold their project's session alone: of the whole knowledge base, of one page
(`DISCUSS_PAGE`) and of a principle (`DISCUSS_PRINCIPLE`). Asking for the same one again returns the live
session, and it and any other session opened on the project alone refuse each other with a 409 that names
what holds it. Otherwise a second request would be typed into the conversation. Two principle discussions
are the same only when idea and place are. `TerminalOpening` (`rekall-core`) decides it and
`page-discussion.ts` mirrors it for the console.

**Discussions beside their subject.** A page discussion is held beside the page and a principle discussion
beside the library, never in the Talk panel. The address carries the session (`?session=`), so a reload or a
link shows it again and hiding it leaves it running. Both use one panel of `chat`: `DiscussionFrame` is the
title, the way back and the footer, and `DiscussionPanel` puts the conversation and the key that asks the
session to save inside it. The form that starts a principle discussion uses the frame alone. Neither piece
knows what is discussed: `knowledge` and `principles` pass the subject, the outcome and the sentence to send,
which `.claude/rk/discussing.md` names, so the two change together.

A principle discussion opens from `principles` on a project with a folder, with an idea of up to 2,000
characters and an optional language, framework and topic. The session reports them (`principle` on the
terminal view), so the panel and the marked square of the map survive a reload. The library is outside the
console's shell, so `usePrincipleDiscussion` listens to the `chat-session` frames itself. What the discussion
saved is not recorded: `lib/principle-outcome.ts` finds it as the principles of the library and of the project
changed since the session started, newest first. One written by hand meanwhile is listed too.

`Bootstrap.vue` mounts the panel once, outside the router's page, and loads it when a talk first opens.
`talk` imports `voice` for the microphone and the voice that reads, `chat` and `thread` for the conversation
and approvals, and `claude` to open the session. None of them imports `talk`; `task` and `knowledge` host
its keys. A live knowledge chat opened from anywhere else shows the panel, through
`src/composables/useShowInTalk.ts`, and the dock leaves out the session a talk already shows.

**Events.** A domain announces a change by implementing `StreamEvent` for its own type (a frame
name and a serialisable payload) and publishing it on its transaction. `events` imports no domain, so
adding an event touches the domain only; a subscriber that acts on one kind reads it with
`downcast::<E>()`.

### Where a feature goes

A new feature is a folder first. What it is decides which kind:

| It is | Where it goes | Examples |
|---|---|---|
| Rekall's data and the rules on it | a domain folder in each layer crate it needs: the entities and queries in `rekall-store`, the rules a session may use in `rekall-core`, the console's writes in `rekall-console`, the routes in `rekall-http`, the tools in `rekall-mcp` | `note`, `step`, `wrapup` |
| Something that knows nothing of Rekall | a crate of its own, depending on no Rekall crate | `rekall-diagram`, `rekall-export` |
| A capability that touches the machine: a process, a file, a socket, outbound HTTP | a port: the trait in a `rekall-core` domain, a thin service over it in `rekall-console`, the implementation in a `rekall-infra` folder, injected by `rekall-app` through `ApiPorts` | the terminals and chat sessions, the backups, the database registry, the release feed, the OS credential store |

- **A rule that needs only data never goes in `rekall-infra`.** One that reads the database is a
  `rekall-core` service (`RunQueueService`, `ConnectionCheckService`); one only the console needs is a
  `rekall-console` service over the port (`DatabaseFolderService` decides which database is active,
  `UpdateCheckService` when the release feed is asked again).
- **A port with one implementation still has a second: the fake in its console service's unit test.**
  That is the seam. Where an end-to-end test needs to swap it too, `StartOptions` carries it.
- **A port that only `rekall-infra` drives is wired in `rekall-app`, not in `ApiPorts`.** `PullRequestHost` is
  the trait in `rekall-core`'s `connection` domain; `TaskPullRequestService` in `rekall-core`'s `worktree`
  domain holds every rule on it (when to push and open, what a refusal or a conflict means) and
  `WorktreeCleaner` in `rekall-infra` calls the service on each step and review move. `rekall-app` builds
  `ConnectionPullRequestHost` and hands it to the service; its fake is `ScriptedPullRequestHost`.
- **A capability that no route reaches and only `rekall-infra` uses gets no port**: the CLI, Claude
  Code's own token (`credentials`), the transcript reader, the update installer the desktop bridge
  calls.

`claude` exists twice on purpose. `rekall-core/src/claude/` reads the entities a launch needs (the
launch target of a task or project, the work left in a task), the models and efforts a session may
start with, and `ResourcePath`, so `rekall-infra` never touches a repository; `rekall-infra` owns
everything with a process, a file or a socket behind it: the terminals, the run queue's worker, the
usage meter, the transcripts, `~/.claude`, the Claude Code installer. A rule that needs the database
goes in the first, one that needs the machine in the second. The run queue's rows and moves are
`RunQueueService` in `rekall-core/src/queue/`, and how skills are grouped is `SkillGroupService` in
`rekall-core/src/skill/`.

At startup, `Instance::ready` schedules workflow file refreshes in the background. For Codex and
Antigravity, the integrations reuse their setup checks for the CLI and the enabled MCP registration
at the running server's URL. Each integration compares its skill and references with the bundled
files, restores them when they are stale or missing, and shares a lock with manual setup. Settings
handles first-time connections and edits to MCP registrations.

The models Claude Code offers come from the installed CLI. `ClaudeModelReader` is the port,
`ClaudeModelService` in `rekall-console` serves it as `GET /api/claude/models`, apart from the MCP
registration status, and `CliClaudeModelReader` in `rekall-infra` implements it with the executable
and login-shell environment sessions launch with. Each read starts the CLI in an empty folder in
stream JSON with no prompt, no tools, no saved session and safe mode, sends only the `initialize`
control message and kills the process once it answers or after fifteen seconds. Nothing is cached. A
missing, unsupported or silent CLI is a 409. `value` is what a session starts with; the effort
fields are null when the CLI omits them.

A launch checks a chosen model for its shape, never against that catalog, so saved choices are read
while the CLI cannot answer. `claude_model_choice` in `rekall-core` takes an alias in any case, or
any value of up to 150 bytes that starts with a letter or digit, holds only letters, digits and
`-_.:/@`, and may end in `[1m]`, passed as spelled. The effort is one of five levels. `default` and
no choice pass no argument. A session opens on the account default over a malformed value; the run
queue refuses it with a 400. The usage ceiling counts a model's weekly window for every value that
names the family, such as `claude-opus-4-8`.

The run queue reads the saved opening at dispatch and the next step's planned provider at a
session boundary. With automatic switching enabled, an applicable limit at the configured ceiling
can select a replacement with verified headroom. It checks Claude Code, Codex and Antigravity in
that order, skipping the intended provider. With no ceiling, a confirmed hard quota can still
trigger a switch. Replacement openings keep the session kind, permission stance and working
directory, and use the replacement provider's account defaults. A planned renewal held by quota
retries the planned opening during the same queue run. Stopping or restarting the queue returns to
the saved entry choices.

The worker checks hard quota while opt-in sessions run and shares each provider's reading across
active queue items. It uses successful, current account and model windows and accounts for paid
overage. Codex requires evidence of exhaustion beyond its whole-number percentage. Claude Code
and Codex Chat can also report a final structured rejection. Antigravity ACP uses the usage
reader. Chat defers a usage-triggered handoff while an approval is pending. Terminal exposes
no structured approval state, so mid-step usage handoff requires a Terminal that skips permission
prompts. The queue checks the ceiling at eligible claim boundaries in either permission mode.

The host verifies shutdown and releases unfinished work before the worker rereads the task.
A committed claim takes precedence and an interrupted flow keeps its open visit. A successful
handoff keeps the queue slot and publishes the provider change in the item's detail. The fresh
session loads Rekall context and inspects existing files. When every alternative is unavailable,
the item waits for the intended provider's reset or recheck. The queue enters a hold once its
other active items finish.

In the console `useClaudeModelsStore` holds the last catalog answered and `ClaudeCodeSection` asks for
it on every opening. `claude-model-choices.ts` turns it into the picker's options: without a catalog
the family aliases, always with the saved value. Only a pick writes a preference, and
`preferredModel` accepts any value shaped like one a launch takes.

In the console, `HeaderNavigation` holds Back, Forward, the menu and the project switcher
on the left of the header. The menu lists one row per page in one column, with Projects covering
the project, company and connection views. `AppHeaderChrome` draws the session provider selector on the
right, a keycap tinted for its provider that names the model and effort the next session starts on, beside the status capsule where `HeaderStatus` puts the
account usage, the run queue and the review count; the two are centred in the room before the
header actions. Each `AccountUsageMeter` packs its provider mark and percentage into a fixed-width
dial. Its popover shows the provider's limit windows and reset times. The selector's menu
(`HeaderSessionProvider`) switches provider, model and effort; `useLaunchModelChoices` gives the three
providers' lists one shape. The selector and Settings share the preferences in `session-launch.ts` and
`claude-launch.ts`, persisted in browser storage through `launch-storage.ts`, whose reads are reactive so
either view follows a save made in the other; the provider alone keeps a visit fallback when storage
refuses writes. `useRunProvider` serves the actions that type into a live session (Discuss, Plan, Replan,
Refine and the like) and resolves them to that session's provider or the global choice for a new
one. `useWorkProvider` serves the actions that start the work (Run here, the chat and terminal
panes' open). It uses the provider of a live session that works steps, then the provider set for
the next planned session, then the header selection. The task actions, project task preview, chat
and terminal show that same provider's mark inside **Run here**. The session store handles launch
conflicts and view fallback.

Planning sessions open with `/rk <anchors> plan`, report `PLAN` and never follow steps.
HTTP accepts `PLAN_FLOW` as an alias for `PLAN`, and the console reads a stored `PLAN_FLOW`
session as `PLAN`. The run menu, the empty Plan tab and Help offer one Plan action and one copyable
`plan` command; none asks for a shape. The shared planning instructions ignore a bare
`flow` immediately after `plan` in older commands. The session chooses the execution path.
For a fixed sequence, including a routine final check, it calls `rekall_propose_step` once per step.
Only a result that changes the next action calls for `rekall_propose_flow`, with named outcomes,
reachable exits and bounded retries. A refusal leaves existing work in place. Replacing draft
or open steps requires an explicit `replan`.

A revision defaults to `IMPLEMENTATION` without steps, `PLAN` with unfinished steps or drafts,
and `AUTO` when every step is claimed or done. A pending edit keeps its target until retargeted.
The `revise` session compares the old and new descriptions in its pass. Auto handles a cohesive
change directly. For a file edit on an auto-commit checklist, it works one follow-up step so
the claim can commit it. Larger changes append steps and mark fresh sessions at context changes.
The reply names the steps before execution, so the next session can follow the checklist without
replaying the pass. Chat and terminal renewal follow the work a live session has received, even
when it originally opened for planning. Renewal starts in `WORK` mode.

The Plan tab draws both kinds on one canvas and opens on it for any plan with steps; the
person's pick of List is kept through live updates and cleared when the task changes. A plan
whose steps carry no routes is a checklist: `layoutFlow` is given `ChainDrawing` only by
`FlowCanvas` and draws Start, the steps in position order and End as layout, with no link ids,
visits or writes; any saved route returns the whole plan to its routed drawing. The selected
step opens `FlowInspector`, which reads before it edits: state, title, the guide's first prose
line (the detail when there is no guide), the routes with the one a visit actually left by marked
Taken, or the next step of a checklist, and the visits. Editing the routes and the visit limit
is an explicit state, opened by Edit routes or by drawing a route, which preselects its
destination and saves nothing until its outcome is added. The panel folds under the canvas
below 52rem of the Plan tab. Selection and editing use the shared disclosure transition, not
while the keyboard moves the selection. Open full step swaps the canvas for the existing
decision panel with the list hidden: both audiences, Previous and Next, J and K, the same
editor and the same claim decisions. Esc returns to the canvas with the last step read
selected; reading changes no review state. Review next opens the first claim the same way, and
a search or review request for a step opens it in List.

Single-step acceptance belongs to the open Plan tab. After the write succeeds, the Plan footer
names the accepted step and offers Reopen while the panel advances to the next claim or open step.
The footer also follows the reader back to the overview or canvas at the end of the plan. It shows
the latest acceptance until dismissed, the step leaves Done, or the reader leaves the plan.

`QueueLaunchDialog` seeds a local draft with the next plan session's provider or the header's
provider, then uses that provider's saved model and effort. It shares the header's catalog and
effort rules. A failed catalog read keeps the last choices and offers Retry. An unstarted live
`PLAN` session (`worksSteps == false`) stays confirmable with a handoff notice and sends its
`planningSessionId` so the server closes it before saving; any other live session or a `PLAN`
session that already took work still blocks queueing. Confirming saves the draft on the entry,
refreshes the session list when a planning session was closed, and a refusal leaves the dialog
open. The run menu adds and arms the queue, while the queue picker adds an entry without arming it.
`QueueOrderRow` shows the saved provider, model and effort, and shows the active provider when it
differs. The row uses the worker's detail for a switch or quota wait. The session list refreshes on
handoff even when the current step stays the same, so Watch and Stop use the replacement session.
Both queue write routes accept optional per-entry launch settings and an optional
`planningSessionId`. When a live session exists on the task, the server closes only an unstarted
`Plan` session matching that exact ID outside the write transaction and returns `409 Conflict`
otherwise without touching the queue. For Claude Code, a
`claudeOptions` object saves each choice, with null values delegating to the account. When the
object is omitted, the worker uses the queue-wide model and effort. Claude Code permissions and
the session view still come from queue settings. The worker resolves the launch before checking
usage so the model-specific limit applies to the model it opens. A fresh session on the same
item keeps the running session's launch settings.

The queue settings endpoint (`PUT /api/run-queue/settings`) accepts an optional boolean
`autoSwitchProvider`. Omission or null preserves the saved preference. Explicit false turns it
off. Queue reads and `run-queue` events report the saved boolean. The console treats an older frame
without the field as false. The queue sidebar saves the setting beside the usage ceiling through
the debounced settings route. The ceiling applies at launch and claim checkpoints, and confirmed
hard quota can restart unfinished work even with no ceiling. Terminal sessions with permission
prompts use the normal checkpoints.

### Adding a field or a capability

A field on an entity:

1. A migration in `rekall-store/src/migration/` with the next number, declared in `mod.rs` and listed
   in `migrator.rs`. A released migration is never edited.
2. The column on the entity in `rekall-store/src/<domain>/`, its length in `constraints` when it has
   one, and its write through `repo::update_if_changed`.
3. The service that writes it: its command and view in `rekall-console` for a console write, or the
   `rekall-core` service when a session reads or writes it.
4. The request and response in `rekall-http/src/<domain>/`, mapped with `From` impls in their files.
5. The tool's input and output in `rekall-mcp/src/<domain>/`, when a session reads or writes it.
6. The type in `rekall-ui/src/features/<feature>/model` and the call in its `api`.
7. The entity's row in §4, in the same commit.

A capability that touches the machine:

1. The trait and the types it carries in the `rekall-core` domain that uses it, answering
   `RekallError` through `Result`.
2. A thin service over it in the same domain of `rekall-console`, with a unit test over a fake.
3. The implementation in a `rekall-infra` folder, holding no rule that needs only data.
4. A field on `ApiPorts`, the service built from it in `ApiState::new`, and the implementation
   built in `rekall-app` (from `StartOptions` when a test swaps it).
5. The controller in `rekall-http` calls the console service.
6. A new domain folder goes in its crate's table in `domain_edges.rs` and in the tables above.

### Stack

| Component | Choice | Note |
|---|---|---|
| Language | Rust (1.85+) | One binary, no runtime to install |
| HTTP | Axum on Tokio | REST, SSE and the terminal's WebSocket on one port |
| Persistence | SeaORM over SQLite | Explicit transactions (`in_write!` / `in_read!`), events published after commit |
| Migrations | SeaORM migrations | One per schema change, applied at startup |
| Database | SQLite, file | Embedded. No server to start |
| MCP server | Hand-rolled | MCP over HTTP is three JSON-RPC methods and one POST endpoint |
| Frontend | Vue 3 + Vite | |
| Document editing | `md-editor-v3` with a CodeMirror live preview | Toolbar over the markdown source, not a WYSIWYG. A WYSIWYG keeps its own tree and regenerates the source on every edit, and that source is what MCP hands to Claude verbatim. The live preview (`rekall-ui/src/common/live-preview/`) only decorates the source: it hides markup off the caret's line and draws tables, code and diagrams as widgets (a mermaid fence is drawn like a Diagram sheet: the console's own components for sequence, flowchart, state, class and ER, Mermaid in the console theme for the rest; the read view draws the same way, from a frame a markdown-it rule leaves in place of the fence), and a table edit rewrites that cell or that table alone |
| Tests | `cargo test`; end-to-end suites on a real port and a file database | |
| Desktop | Tauri v2 | The same server in-process, a WebView window, three native bridges |

On macOS, `make install` builds the Tauri app bundle and copies it directly into `/Applications`, reusing Cargo's build cache. `make dmg` packages the app into a versioned disk image for distribution or for `make app` to run from.

---

### Review inbox

Claims filters the queue before grouping by project ID and task ID. Projects and their tasks appear in order of their first matching claim. Display order also drives keyboard traversal, deep-link selection and the fallback when a claim disappears. Both review tabs show the same project icon, title and company header.

Claims uses existing task and step acceptance operations. The task header offers bulk acceptance with confirmation when every unfinished step has been claimed. The step row can accept that step or open Plan, where the full evidence and send-back controls live. At a task width below 39rem, actions move below the claim text and keep their column alignment.

### Static mockup review

A task session calls `rekall_preview` with `anchors` and `action` (`prepare`, `publish` or `stop`).
Prepare returns the absolute draft and shared asset directories under the instance database folder.
Drafts live in `previews/<project-id>/tasks/<task-id>/draft/`. Sessions copy reusable assets from
`previews/<project-id>/shared/` into the draft and refer to them with relative URLs. The draft uses
standalone HTML and CSS only with example data (states use radio buttons, `<details>` or `:target`).
The project runtime stays off.

Publishing validates and snapshots the whole draft, refusing any `<script>` element, `on*` event
handler attribute or `javascript:` URL with a 400 error instead of stripping scripts silently. The
listener serves one current revision at a time under revision-specific asset URLs. Updates keep the
opening URL and comment count. Invalid drafts leave the published snapshot intact. Rekall's overlay
submits comments against the displayed revision and preserves the draft on rejection. Publishing
again updates the same browser tab.

**Open mockup** appears on the task after the first publication. The console reads `GET /api/previews`
or `GET /api/tasks/{id}/preview`, and uses `DELETE /api/tasks/{id}/preview` to stop the listener.
Published snapshots are in memory. Stop or server shutdown closes the listener and leaves the working
files available for another publication without lifting a waiting hold.

When `live_preview` is enabled, the project context field and the packaged `/rk` command and mode
files (`rk.md`, `planning.md`, `stepping.md`, `replanning.md`, `revising.md`) require screen-changing
work to start with a mockup step ahead of implementation steps. After publishing, the session writes
no application code, claims nothing and waits, applying browser comments and republishing until the
user presses **OK** (`POST /__rekall_preview/approve`), which exports the snapshot and `comments.md`
to `approved/`, records `APPROVED`, notifies any live session, stops the listener and lifts the claim
hold. Subsequent steps build from the approved files named in `<mockup state="approved">`.

## 4. Model

```
Company ──< Project ──< Task ──< Document
                         │
                         ├──< TaskStep ──< StepLink
                         ├──< StepVisit
                         ├──< TokenUsage
                         ├──> Task (its epic, optional)
                         └──1 Wrapup

Company ──< ExternalConnection ──< ConnectionAccess
                    │
Project ──< ProjectConnection >──┘

Project ──< DeploymentGraph ──< GraphStep ──< GraphRoute
                                    └──> ExternalConnection (optional)

Project ──< ProjectDependency
Project ──< VulnerabilityExposure >── SecurityAdvisory
                    └──> Task (the fix, optional)
```

| Table | Anchored by | Columns of note |
|---|---|---|
| `company` | `name`, unique | `description` |
| `project` | `label`, unique per company | `task_key` (two to four capital letters, unique across every company: the first half of its tasks' codes; migration `086-task-code`), `title`, `status`, `description`, `company_id`, `main_branch` (the branch a task's branch starts from and is merged into, null for the folder's current one; migration `075-task-manager`), `pull_request_flow` (whether accepted work reaches the main branch through a pull request, off by default; migration `081-pull-request-flow`), `knowledge_proposals` (whether a session finishing work proposes what it adds to the knowledge base, on by default; migration `104-project-knowledge-proposals`), `review_session_writes` (whether a page or component a session writes directly waits for a person, off by default; migration `105-project-review-session-writes`), `auto_approve_steps` (whether a session's claim is approved at once: a step by `TaskStepService::approve_claim_in`, which `FlowService::transition_in` calls after the move to `CLAIMED`, and a task with no steps claimed by its wrapup by `TaskReviewService::accept_claim_automatically`, which leaves its `status` alone; off by default; migration `109-project-auto-approve-steps`), `live_preview` (whether ordinary tasks can prepare and publish static mockups for browser review; off by default; migration `116-project-live-preview`) |
| `task` | `code`, unique across every project | `number` (its place in its project, counted from 1: one past the highest the project holds), `label` (an internal slug, unique per project: the name of its branch and worktree, and what an anchor written before codes existed still names; migration `086-task-code`), `title`, `status`, `description`, `project_id`, `graph_laid_at` (when a deployment graph was laid on it), `release_skipped` (the project's release graph is not laid when the console runs it; migration `054-release-on-run`), `kind` (`TASK` or `EPIC`), `epic_id` (the epic of the same project it belongs to, set null when the epic is deleted; migration `055-epic`), `quick` (started from one line of text; at most one still open or running per project), `auto_accepted` (accepted by Rekall when the wrapup landed, not by a person; cleared when the review line moves again; migration `063-quick-task`), `review_feedback` (the reason a whole task was sent back, shown to the next session until it claims the work or the person undoes the decision; migration `110-task-review-feedback`), `merge_awaits_clean_worktree` (the accepted branch waits only for the worktree's uncommitted files to be gone, so its merge is retried whatever the status; migration `100-merge-waits-for-clean-worktree`) |
| `run_queue` | single queue | Queue state, schedule, usage ceiling and session settings. The queue-wide `auto_switch_provider` preference defaults to false on new and upgraded queues (migration `114-run-queue-auto-switch-provider`). |
| `run_queue_item` | through its task | `provider` defaults to Claude Code, including for existing rows. Codex entries store their own model, effort and permission preference (migration `097-run-queue-provider`). Claude Code entries can store a model and effort, including explicit account defaults (migration `099-run-queue-claude-options`). Antigravity entries store their own model and permission preference (migration `106-antigravity-provider`). Queue reads and events carry the saved options. |
| `task_pull_request` | through its task | `task_id` (the key: one row per task of a project with the pull request flow on, once its work was first claimed), `number` and `url` (the pull request, or GitLab merge request, open for its branch), `failure` (why it was not opened or not merged, cleared by the next move that works), `merged_at` (when the host merged it); deleted with its task (migrations `082-task-pull-request` and `083-pull-request-merged`) |
| `task_tracker_link` | through its task | `task_id` (the key: one row per task that was ever pushed to its project's task manager, none for one that was not), `issue_key` and `issue_url` (the issue the task manager holds for it), `sync_error` (why the last write there failed, cleared by the next that works), `synced_fingerprint` (a fingerprint of the title and description last written, which says whether the task changed since); deleted with its task (migrations `075-task-manager`, `080-task-tracker-link` and `085-task-tracker-synced-content`) |
| `tracker_picture` | through its task | `task_id`, `destination` (the repository the picture was uploaded to, or the Jira issue holding the attachment, as a web address) and `picture_path` (under `images/`, without `/api/images/`, so a row is no use of the picture): together the key. `remote_reference` (how the tracker refers to its copy), `created_at`; written once per upload, deleted with its task (migration `096-tracker-picture`) |
| `document` | through its task | `task_id`, `position` (its place on the task, dense from zero), `title`, `kind`, `body_markdown`, `context_mode`; deleted with its task (migration `084-note-owned-by-task`) |
| `task_step` | through its task | `task_id`, `title`, `guide_markdown` (the guide: what the step is, written for the developer who reviews it; never sent to a working session and untouched by a send-back), `body_markdown` (the detail: what the session that works the step receives), `done`, `done_at`, `position`, `flow_x`/`flow_y` (where it was dragged on the flow canvas, null for the automatic layout), `max_visits` (how many times a flow may enter it, null for no limit), `starts_session` (whether it opens a fresh Claude session instead of joining the one the step before it ran in), `session_provider` (the provider of the session the step opens, `CLAUDE`, `CODEX` or `ANTIGRAVITY`; null on a step that joins one), `connection_id` (the company connection it reaches, set when a deployment graph laid it; null when the connection is deleted) |
| `step_link` | through its task | `task_id`, `from_step_id`, `to_step_id` (null: the route ends the flow), `outcome` unique per `from_step_id`, `position`; deleted with either step |
| `step_visit` | through its task | `task_id`, `step_id`, `ordinal` unique per task, `entered_at`, `left_at`, `outcome`, `report` (what the claim that closed it reported; migration `053-visit-report`); deleted with its step |
| `step_snapshot` | through its task | `task_id`, `step_id` (null for a task with no steps), `taken_at`; at most one per step and one per task, replaced each time the work goes from open to running on an auto-commit project, for a task with no worktree of its own; deleted with its task or step (migration `060-step-snapshot`) |
| `step_snapshot_file` | through its snapshot | `snapshot_id`, `path` (relative to the repository root), `content_hash` (git's hash of the file when the snapshot was taken, null for a file already deleted); a snapshot with no file rows is a clean tree, not a missing snapshot |
| `commit_reference` | through its task | `task_id`, `step_id` (set null when the step is deleted, so the commit stays on its task; migration `076-commit-reference-step-kept`), `commit_hash`, `comment`, `diff`, `in_context`; indexed by task and by step; deleted with its task |
| `wrapup` | through its task | `task_id` unique, `body_markdown`, `written_by` |
| `mockup_review` | through its task | `task_id` (the key: one row per task that has published a static mockup), `state` (`WAITING` or `APPROVED`), `step_id` (nullable, set null when the step is deleted, indexed), `revision`, `approved_path` (nullable), `updated_at`; holds session claims while `WAITING` and `live_preview` is on; deleted with its task (migration `117-mockup-review`) |
| `principle_set` | `id` | `name`, `description` (nullable), `parent_id` (nullable: none on a language, the language on a framework; a language that holds frameworks cannot be deleted), `general` (true on exactly one set, which has no parent: a check and a unique index hold it); listed with General first, then each language before its frameworks, both by name; lives outside any project (migrations `118-principle`, `119-principle-layers`, `120-principle-general`, which makes an existing language named General the general set, with its principles and the projects that use it, or creates an empty one) |
| `principle_topic` | `id` | `name` (at most 80 characters), `hint` (nullable, at most 200), `position`; what a principle is about, one list for every language, framework and project, never empty |
| `principle` | through its set or project | `set_id` or `project_id` (a check refuses both and neither), `topic_id`, `title`, `body_markdown`; listed by creation, oldest first; deleted with its set or project |
| `project_principle_set` | through its project | `project_id` and `set_id`, together the key: the project takes every principle of the set, now and later; deleted with either |
| `project_principle` | through its project | `project_id` and `principle_id`, together the key: the project takes this one principle; deleted with either |
| `project_principle_exclusion` | through its project | `project_id` and `principle_id`, together the key: the project leaves this principle out of a set it takes whole; deleted with either |
| `task_principle_set` | through its task | `task_id`, `step_id` (null when the task itself names the set), `set_id`: a language or a framework the work touches (§4.8). A set is named once per step and once per task, the step is a step of that task, and a row is deleted with its task, step or set (migration `122-task-principle-set`) |
| `project_component` | through its project | `project_id`, `name`, `folder`, `description`, `position` |
| `knowledge_change` | through its project | `project_id`, `subject` (`PAGE`, `COORDINATE`, `BLUEPRINT`, `COMPONENT`), `action` (`ADD`, `REWRITE`, `REMOVE`), `target_key` (the record's name: one pending change per subject and key, ignoring case), `before_snapshot` and `after_snapshot` (the record as it was and as proposed, typed JSON; none before an add, none after a removal), `reason`, `source_task_codes`, `state` (`PENDING`, `ACCEPTED`, `REJECTED`), `decided_at`, `run_id` (the restructure that proposed it: one `rekall_propose_knowledge` call with `restructure`; none for any other writer), `kept_at` and `reverted_at` (a person's decision on what a run's accepted change applied; migration `107-knowledge-change-run`); deleted with its project (migration `102-knowledge-change`) |
| `knowledge_coverage` | through its task | `task_id` (the key), `covered_at`: a task whose knowledge has been proposed, so a scan skips it; deleted with its task (migration `102-knowledge-change`) |
| `knowledge_version` | through its project | `project_id`, `subject` (`PAGE`, `COMPONENT`, `BLUEPRINT`), `record_id` (the page or component, or the project for its blueprint; no foreign key, so a removed record keeps its versions), `number` (unique per record), `snapshot` (typed JSON: a page with its area and entries, a component, or the blueprint), `reason` (why it was replaced), `source_task_codes`, `change_id` (the accepted change behind it, set null with it; a revert's own version has none and the reason `Replaced by a revert of a restructure`), `created_at`; five per record, deleted with its project or when a person deletes the record (migration `103-knowledge-version`) |
| `section_coordinate` | through its page | `project_id`, `section_id`, `name`, `address` (a URL, command or path, never holding a credential), `environment` (empty for none), `note`, `project_connection_id` and `source_task_id` (each set null when the connection or the task goes), `position` on its page; `name` and `environment` unique per project ignoring case, checked by the service; deleted with its page or project (migration `101-section-coordinate`) |
| `diagram` | through its project | `project_id`, `task_id` (set null when the task goes), `title`, `question`, `kinds`, `walkthrough`, `document_json` (the whole `rekall-diagram` document), `commit_hash` (nullable, up to 64 hexadecimal characters, recorded only when every cited file matches `HEAD`, migration `112-diagram-commit-hash`); deleted with its project |
| `walkthrough_note` | through its diagram | `diagram_id`, `sheet` (the sheet's index), `message` (the step's `#n`), `author` (`PERSON`, `SESSION`), `question` (only on a session's answer, up to 500 characters), `body` (up to 8,000); migration `115-walkthrough-note`; deleted with its diagram |
| `project_export` | through its project | `project_id`, `format` (`PDF`, `DOCX`), `status` (`DONE`, `FAILED`), `summary` (what was exported, in a line), `file_name`, `size_bytes`, `diagrams_missing` (the diagrams the file holds an error paragraph for), `failure_kind` (`RENDER`, `STORAGE`) and `failure_message` (set exactly when it failed), `created_at`; migration `m095_project_export`; deleted with its project |
| `project_export_file` | through its export | `export_id` (the key), `bytes`; a table of its own so a listing never reads a file; deleted with its export |
| `done_check` | through its project | `project_id`, `step_id` (null: the check runs for every step of the project), `label`, `command`, `folder` (relative to the project folder, null for the folder itself), `timeout_seconds` (1 to 3600), `position` within its scope (the project's checks, or one step's); deleted with its project or step (migration `061-done-check`; not `check`, a SQL keyword). Written by the console only |
| `done_check_result` | through its check | `check_id`, `task_id`, `step_id` (null for a task with no steps), `passed`, `exit_code` (null when it timed out), `output_tail`, `ran_at`, `duration_ms`; deleted with its check, task or step. Written by `CheckExecutionService` in `rekall-core`, one row per run, the failing run included |
| `deployment_graph` | through its project | `project_id`, `title` (unique per project, ignoring case), `description`, `release_default` (laid on every task the console runs; at most one per project); deleted with its project |
| `graph_step` | through its graph | `graph_id`, `position` (0 is where the flow begins), `title`, `body_markdown`, `connection_id` (null when it reaches nothing or the connection is deleted), `max_visits`, `flow_x`/`flow_y` (where it was dragged on the graph's canvas, null for the automatic layout; migration `050-graph-step-place`); rewritten whole with its graph |
| `graph_route` | through its graph | `graph_id`, `from_step_id`, `to_step_id` (null: the route ends the flow), `outcome` unique per `from_step_id`, `position`; deleted with either step |
| `external_connection` | `label`, unique across the workspace | `title`, `kind` (`GITLAB`, `GITHUB`, `KUBERNETES`, `JIRA`, `CONFLUENCE`, `GRAFANA`), `base_url` (the GitLab instance, GitHub server, Jira site, Confluence site or Grafana instance, or the server read from an imported kubeconfig), `kube_context`, `proxy_url` (Jira and Grafana only: the proxy its calls go through), `accept_self_signed` (Grafana only: its certificate is not verified; migration `072-connection-self-signed`), `root_path` (GitLab and GitHub only: the group, namespace or owner its credential covers, without a slash at either end; migration `059-shared-connection`), `secret_ref` (the OS keychain account holding the credential, generated, unique), `secret_set_at` (null while no credential is stored). It belongs to no company: `connection_company` says who it is shared with. No column holds a credential |
| `connection_company` | the pair `connection_id`, `company_id` | The companies a connection is shared with; a project can bind a connection only when its company is one of them. Deleted with either side, so deleting a company unshares its connections and keeps them |
| `project_connection` | `label`, unique per project | `project_id`, `connection_id`, `target` (GitLab project path, Kubernetes namespace, Jira project key, Confluence space key or Grafana folder UID; a Jira or Confluence target is checked against the site before it is kept). `task_manager` (the project's one task manager, at most one binding per project; migration `075-task-manager`). A project may bind one connection several times, one target each; the label starts as the connection's and is what a session names the binding by (migration `051-binding-label`). Deleted with either side |
| `connection_access` | through its connection | `connection_id`, `task_id` (set null when the task goes), `terminal_id`, `accessed_at`, `granted`, `reason` (why the request was refused); append-only, never a credential |
| `project_dependency` | through its project | `project_id`, `ecosystem`, `name`, `version`, `manifest` (the declaring file, relative to the project's folder), `created_at`; unique per project, ecosystem, name and version; replaced whole |
| `security_advisory` | `ghsa_id`, unique | `cve_id`, `summary`, `description`, `url`, `published_at`, `severity` (GitHub's, upper-cased; `CRITICAL` on advisories recorded before it), `malware`, `affected_json` (the packages it affects, one entry per release line: ecosystem, name, vulnerable range, first patched version, vulnerable functions) |
| `vulnerability_exposure` | through its project | `project_id`, `advisory_id`, `ecosystem`, `package_name` and `package_version` unique together (one exposure per package version an advisory reaches), `verdict` (`AFFECTED`, `NOT_AFFECTED`, null until judged), `reasoning`, `conclusion` (why the project is or is not affected, in plain words; null on verdicts given before it), `assessed_at`, `assessed_commit` (the project's `HEAD` at the verdict), `fix_task_id` (set null when the task goes); deleted with its project or advisory |
| `scan_scope` | one row | `include_high`, `include_malware`; absent until first changed, which reads as both off |
| `working_set_task` | `task_id` | `position` (from zero, kept without gaps; the tasks a person keeps open, in the order they were opened). Deleted with its task |
| `working_set_place` | `project_id` | `task_id`, the task last seen in the project, or empty for its task list; set to empty when that task is deleted, and moved to the next open task of the project (or empty) when that task is closed or moved to another project. Deleted with its project |
| `telemetry_setting` | one row | `enabled`, `host` (the Langfuse address), `public_key`, `log_content` (whether prompt and command text travel with the traces); absent until first saved, which reads as off. The secret key is in the credential store under `langfuse-secret-key`, never in the row |
| `developer_profile` | one row | `role` (up to 200 characters), `familiar_with`, `learning` (rendered as `explain-more`), `preferences` (each up to 2,000); trimmed on save, too long is a 400; absent until first saved, which renders no `<developer>` block |
| `token_usage` | through its task | `session_id`, `task_id`, `step_id`, the four token counts, `spent_on` |
| `transcript_scan` | `session_id` | `scanned_bytes`, `scanned_at` |
| `task_skill` | through its task | `task_id`, `step_id` (null for the task's own), `skill_name`, `arguments` (optional), `position`; deleted with its task or step |
| `tag_skill` | through its tag | `tag_id`, `skill_name`, `arguments` (optional), `position`; deleted with its tag |
| `skill_placement` | `skill_path` | `group_label`, `placed_at`; no foreign key: the skill is a file under `~/.claude` |

`task.project_id` and `project.company_id` are both `ON DELETE CASCADE`: a project's tasks have
no meaning without it, and neither do a company's projects. The blast radius of deleting a
company is large, which makes it the interface's job to state it before anyone clicks.

### The label and the title are separate columns

`label` and `title` do two different jobs, kept in two columns:

| Column | Job | Constraint |
|---|---|---|
| `label` | What the anchor resolves | Slug: `^[a-z0-9]+([._-][a-z0-9]+)*$`. Unique inside its parent. Normalised on write by `Slug.of`, so `Report Builder` is stored as `report-builder` |
| `title` | What it is called on screen | Free text, `NOT NULL`. Changing it never moves an anchor |
| `description` | What it is about | Markdown, up to 100,000 characters. The brief the work is measured against, handed to Claude in a `<description>` tag on every context that loads the record |

Normalised rather than rejected: what someone types into a label field is a name, and what the
anchor needs is an identifier, and the two differ by punctuation and nothing else. Only a value
with nothing usable left in it is refused, as a 400.

The label is validated with `@Pattern` on the entity as well, so a write that bypasses the
service cannot leave an anchor the grammar cannot carry. Changing a label is allowed and moves
the anchor; nothing stored points at one, so what breaks is outside the application, and saying
so before the save is the interface's job.

Project labels are unique per company rather than globally, for the same reason task labels are
unique per project: two companies routinely have a project called `website`. A bare
`project:website` that matches twice is reported as ambiguous, with each candidate written as
`company:<name> project:<label>`. Every tool that takes a project alone (`rekall_create_task`,
`rekall_search`, `rekall_inventory`, `rekall_vulnerabilities`, `rekall_assess_vulnerability`,
`rekall_diagram`, `rekall_read_sections`) accepts that pair as its anchors, and `ProjectRef` in
`rekall-core` carries it down to `load::resolve_project`. A task is named by its globally unique code,
so a task anchor never needs the company.

`rekall_context` also accepts `diagram:<id>` for reconciliation or for a question about a walkthrough
step. The `context` domain loads the stored document through `diagram` and renders its drift report
and, for an older walkthrough, whether it needs a developer explanation. See [diagram drift](DIAGRAMS.md#drift).

A walkthrough can link its answer to chapters and show provenance, objects, terms, rules tied to
steps, parallel variants, failure paths and loop counts. See [the diagram format](DIAGRAMS.md#explanation).
The `ASK_STEP` terminal mode opens `/rk <anchors> ask diagram:<id> at:<s#n> "<question>"`. The terminal
request uses the diagram domain's question length limit. The session reads the cited code and stores
its answer through `rekall_walkthrough_answer`. A developer's own notes and the session's answers
share storage outside the diagram document, so reconciliation keeps them. See
[notes on steps](DIAGRAMS.md#notes-on-steps).

A task note belongs to **exactly one task** and is deleted with it. Cluster access, a naming
convention and an onboarding step are all notes of that kind, written on the task that needs them.

`task_id` is a foreign key with `ON DELETE CASCADE`, so a note cannot outlive its task or point at
a deleted one. `position` is the note's place on its task, kept dense when a note is deleted.

Migration `084-note-owned-by-task` moved notes that were shared: one on several tasks became one
copy per task, the first task it was attached to keeping the original id, and one on no task was
deleted, since nothing could show it any more.

A task is named by its **code**: its project's key, a dash and its number, `RK-12`. The key is
unique across every company, so a code names one task anywhere and `task:RK-12` needs no project
beside it. The number is one past the highest the project holds, so the number of the newest task can come back once that task is deleted or moved. A task that moves to another project takes
the next number there. Changing a project's key writes every code of the project again in the same
transaction. Codes are compared ignoring case.

The `label` column stays for what needs a stable slug: a new task's label is its code in lowercase, and
it is the name of its git branch and worktree folder. A `project:<label> task:<label>` anchor written
before codes existed still resolves, and so does a `[[task:<label>]]` reference; nothing writes either
any more. An imported Jira issue keeps its issue key as its label, which is how a second import
recognises it.

Migration `086-task-code` gave every project a key suggested from its label (the initials of its
words, then its first letters, then a letter after them, so no two share one) and numbered each
project's tasks from 1 in the order they were created.

### 4.1 The wrapup

A wrapup explains what a task's implementation looks like **now**. It has two readers, so it has two
parts. The developer reads the top: an opening on what a person can do, then one section per concept,
each explained in plain words. The next session reads the end, **For the next session**: commands,
entry files by path, traps and open work. Between the two, **In the knowledge base** names the pages
that hold the task's lasting concepts, on a project that proposes knowledge: the session proposes
those pages first, writes the wrapup, then marks the task read. The wrapup still explains each concept
itself, because a person can reject a proposal. Claude writes a wrapup at the end of a session with
`/rk task:VG-12 wrapup`, and reads it back at the start of the next one, where it arrives with the
task like everything else.

It is defined by what it is not. It is not a changelog (no "added", no "before/after", nothing
dated, nothing phrased as a step someone took), not a generic `Pieces` inventory of bare internal
filenames, and not a build report of vanity metrics (durations, byte sizes, resolutions, test-pass
counts). A sentence that only makes sense to a reader who watched the change happen belongs in a
note. The working notes come last because a text that opens on commands and paths is a reference sheet:
accurate, and read by nobody. The reason a wrapup exists is the failure it replaces — twenty minutes
spent hunting through a repository for what was built and why it works that way, because notes
describe how things were decided and never what they became.

| Decision | Why |
|---|---|
| Its own table, not a `document` with `kind = 'wrapup'` | A document is attached to any number of tasks by construction. That is exactly the shape a wrapup must not have: there is one answer to "what does this task do now", and a row that could hang off three tasks is three answers waiting to disagree |
| `task_id` is `NOT NULL` and unique | "One per task" is then a constraint. A service check reads the table and then writes it, and the two writers this application now has can interleave between those two statements |
| Replaced whole, never appended to; each text kept as a version beside it | A wrapup that accumulated would become the log it is defined against, so the row is one text. `wrapup_version` keeps the last 20 texts per task (`number`, author, the project's `HEAD` when written), written in the transaction that replaces the row, so a rewrite that goes wrong or overwrites a hand edit can be read and restored from the task page. A session never reads them: `rekall_context` carries only the current text, since an old one would be taken for a fact |
| Capped at 20,000 characters, against 100,000 for a note | The cap is where a wrapup that has turned into a log gets caught. If the state of the work does not fit on a screen, what is being written is the process |
| `written_by` is `CLAUDE` or `HAND`, stamped by the transport | The console cannot claim to be Claude and the tool cannot claim to be you: the API stamps `HAND` on anything arriving over HTTP and the tool stamps `CLAUDE` on anything arriving over MCP. A field a client could set is a field that says nothing |
| `ON DELETE CASCADE` on the task | A wrapup describes one task and has no meaning anywhere else |

What is **not** enforced is the rule that matters most: that the text explains the state, rather than
being a changelog, a file inventory or a metric dump. It is not checkable, and a heuristic
that rejected the word "added" or a number would be wrong more often than right. It is stated in
the places sessions and readers see — the `rekall_wrapup` tool description (`rekall-mcp/src/texts.rs`),
the packaged `/rk` contract (`.claude/rk/wrapping-up.md` and `.claude/rk/reader.md`), and the empty
state in the console — pinned by unit tests, and the 600-word nudge and 20,000-character cap catch
the failure mode it produces.

A task carries two more columns for the wrapup: `auto_wrapup`, a boolean, and `wrapup_directive`,
an optional short instruction in the console's own words. They are the standing form of the
directive a session would otherwise pass on every `/rk … wrapup`. `Task.configureWrapup` keeps
the directive null whenever the toggle is off, so a stale instruction never rides along after the
intent behind it is gone. `ContextService` renders them as a `wrapup` field on the task only when
the toggle is on, next to `status` and `steps`; a session reading the context sees that a wrapup
is expected without being asked, and the words it should follow. They travel on the same
`TaskRequest` the description does, edited from `WrapupAutomationBar` under both the description
and steps panes so the setting is reachable from whichever surface the work is driven from, and
nothing about them reaches the MCP write path: the toggle is a hint to the reader, not a trigger.


### 4.6 Exports

A project's blueprint, ticked pages and ticked components become one PDF or Word file (`rekall-export`): the
blueprint first, then pages by context and position, then components by position, each opening with its
title as a level-1 heading and the headings inside it moved one level down. `ProjectExportService` writes
the file in `spawn_blocking`, stores it with its row, and on a failed write or insert records a `FAILED` row with
its kind and returns an error whose message names the kind; a request refused as invalid (nothing ticked, a blank
blueprint alone, an item of another project) is not recorded. Diagrams are decision D9.

Pictures (D11) are read by the server. After the texts are loaded, `PictureService` answers a PNG and a natural
width for every `/api/images/` address in them: an 8-bit PNG as it is, a deeper one, JPEG, WebP and a GIF's first
frame converted with `image`, and an SVG drawn with `resvg` and this machine's fonts at twice its natural size, at
most 4096 pixels a side, reading no file it points to. `rekall-export` is handed `{ address, png, naturalWidth }`
and knows nothing of where they came from: a picture becomes a block of its own, splitting the paragraph it sits in,
aligned by the address ending `#center` or `#right` (left otherwise), fitted to the width it has and never drawn
wider than its natural width at 96 pixels to the inch. A table cell and a heading hold text alone, so a picture
there is its description. An address with no picture handed in prints a "Picture missing" paragraph with the
description and fails nothing; the service logs why. A web picture is not downloaded: its description and address
are printed. The PDF keeps every pixel: `printpdf`'s own image shrinking and JPEG recompression are off.

| Route | Does |
|---|---|
| `POST /api/projects/{id}/exports` | Makes an export from `format` (`pdf`, `docx`), `blueprint`, `sectionIds`, `componentIds` and `diagrams` (`source` and base64 `png`); answers `201` with the entry. A 64 MB body limit on this route only |
| `GET /api/exports` | Every export, newest first, with its project and company |
| `GET /api/exports/{id}/file` | The bytes as an attachment with the format's content type; a failed or unknown export is `404` |
| `DELETE /api/exports/{id}` | Deletes the export and its file, `204` |
| `DELETE /api/exports?companyId&projectId&status` | Deletes every export the filters name, answers `{ "deleted": n }` |

Choose **Export** from Blueprint or from a Knowledge page or component menu. The dialog preselects that item.
The format selector and export actions stay visible while the checklist scrolls. A successful export starts
the download and offers a link back to Exports.

The console lists them on `/exports`, a Library screen, grouped by company then project; filters and search run
over the loaded list and have no route.

### 4.7 Pictures

A picture is a file, not a row (D11). `PictureService` keeps the chosen file, or the bytes of a pasted or
dropped one, in its owner's folder, `<company>/<project>/` followed by the task's code, `blueprint`,
`pages/<title>` or `components/<name>`, and names it `<file name>-<hash>.<format>`. A name that leaves no slug
falls back to the start of the record's id, a file's to `image`. A file already there is written again, so its
modification time says when it was last asked for. How a picture is aligned is no part of its name: the
markdown ends the address with `#center` or `#right`, nothing for left, and the console's style sheets draw it.
A session reads the files themselves: a text it is handed that shows a picture names the folder,
and the session Rekall opens may read it.

An address means nothing outside this machine, so a task's pictures go to its task manager with the text that shows
them: the issue a push writes and the body of the task's pull or merge request. `TrackerPictureService` uploads each
one once per repository, or per Jira issue, remembers it in `tracker_picture` as soon as the tracker takes it, and
rewrites the text to show the copy, without its alignment ending. A new issue is created with the descriptions of its
pictures, its key is kept, and it is rewritten once they are uploaded. A refused upload fails the push as any tracker
failure does, and the description there is left as it was; a picture missing from disk is sent as its description and
logged.

| Task manager | Upload (`HttpTaskTracker`) | What the text shows |
|---|---|---|
| GitHub | `POST https://uploads.github.com/user-attachments/assets`, with the repository's numeric id; nothing is committed | `![description](asset address)` |
| GitLab | `POST /api/v4/projects/{path}/uploads` | `![description](/uploads/...)` |
| Jira Data Center | `POST /rest/api/2/issue/{key}/attachments` | `!file name!` |
| Jira Cloud | `POST /rest/api/3/issue/{key}/attachments` | a link named after the file: showing an attachment inside the description's document format is not documented |

The GitHub endpoint is the one `gh` attaches files with, and the risks of using it are accepted: GitHub does not
document it, so it can change without notice; it takes a classic or OAuth token with write access to the repository
(a 404 says the token may not write there); and a GitHub Enterprise Server has no such endpoint, so a text with a
picture is refused there.

| Route | Does |
|---|---|
| `POST /api/images` | Copies the file at `sourcePath` for `owner` (`kind` `TASK`, `BLUEPRINT`, `PAGE` or `COMPONENT`, and `id`; a blueprint is named by its project's id) and answers `201` with its `url`. Not a picture, past 10 MB, not a file or a relative path is `400`, an unknown owner `404`, a database that is not a file `409` |
| `POST /api/image-uploads?ownerKind=&ownerId=&name=` | The same for a pasted or dropped picture, sent as the request body: `ownerKind` and `ownerId` as `owner` above, `name` the file it came from, `pasted-image` without one. Same answer, content check, 10 MB limit and refusals |
| `GET /api/images/{path}` | The bytes with their content type, cacheable for good, `nosniff` and same-origin only; an SVG carries a sandboxing `Content-Security-Policy`, so one opened directly runs no script. Anything that is not a picture's path is `404` |
| `GET /api/image-thumbnail?path=` | A preview of the file at the absolute `path`, for the picker, under the content check and 10 MB limit of an import, else `400`; nothing is copied. PNG, JPEG, WebP and a GIF's first frame come back as a PNG fitting 320 pixels, never enlarged and turned as their EXIF orientation says; an SVG as it is. The headers of `GET /api/images/{path}`, so no other page can embed it and probe your files, but `Cache-Control: private, no-cache` |
| `POST /api/image-cleanup` | Starts a search for unused pictures, `202`. `409` while a run is under way, while a list waits to be deleted or discarded, or on a database that is not a file |
| `GET /api/image-cleanup` | The `state` and what it has: `percentage` while `SEARCHING` or `DELETING`; `pictures` (`url`, `folder`, `sizeBytes`) and `totalBytes` when `READY`; `removed`, `freedBytes`, `kept` and `notDeleted` when `FINISHED`; `message` when `FAILED`; nothing more when `IDLE` |
| `POST /api/image-cleanup/deletion` | Deletes the listed pictures, `202`; `409` without a list |
| `DELETE /api/image-cleanup` | Discards the list, `204`; `409` without one |

**Unused pictures.** Nothing counts what shows a picture, since many writers save markdown: `PictureCleanupService`
(`rekall-console`) reads it all. A picture is in use while any text column of any table contains
`/api/images/<its path>`. The tables and columns come from the schema (`picture_text` in `rekall-store`, leaving out
SQLite's own tables and the migrations'), so a column added later is read too, and old wrapup versions and earlier step
passes count as use. `tracker_picture` holds paths without that prefix, so an upload is not a use. One run at a time
goes on in the background and is kept in memory, so a restart goes back to idle. A search reads 200 rows per read
transaction, so writing goes on, and reports the rows read over the rows counted when it started; a deletion reports
the files handled over the files listed. Each change of state, whole percentage or count is a `picture-cleanup` frame
on the event stream (`PictureCleanupStreamEvent`: `state`, `percentage`, and `count`, the pictures listed or removed).

- Only a file whose path is a `PicturePath` is listed, so nothing else under `images/` is ever deleted, and links are
  not followed.
- A file written less than 24 hours ago is never listed: its text may not be saved yet.
- A deletion removes listed files only, after asking the texts and each file's age again, so a picture linked or
  written again since the search is kept.
- A failed read deletes nothing. A file that cannot be deleted is logged and counted, and the others still go.
- A deletion is for good. It removes the folders left empty, never `images/` itself.

### 4.8 Principles

A principle lives under **General**, when it holds in any language, under a **language**, under one of
its **frameworks**, or in one project, and is filed under a **topic**: one list, in one order, for every
one of them. A person writes, files, moves, deletes and chooses principles through the console services.
A session, when asked, adds or rewrites one principle at a time (`rekall_principle`): under General, a
language, a framework inside it or one project, and filed under a topic that exists, creating a language
or framework that is missing. It deletes nothing, creates no topic and changes no project's choice, and an open console hears its write like any
other. `rekall_read_principles` gives it the topics with their hints and the principles there are:
their titles, one text by `title`, or with `whole` the text of every principle of a language, a
framework or a project. A context gives a session their text only when it plans or writes code, and a
session working a task of an auto-commit project only those of the work (§5).

The rules the services hold:

- A name is unique among languages, and among the frameworks of one language; a topic's name is unique;
  a principle's title is unique within its set or its project. All ignoring case.
- There is one General. It is always there, holds no frameworks and cannot be renamed, moved or deleted;
  its description and its principles can change. A project takes or picks from it as from a language.
- Below it there are two levels: a framework's parent is a language. A language that holds frameworks can be
  neither deleted nor moved under another.
- Deleting a topic moves its principles, the projects' own included, to a topic named with it. The
  last topic cannot be deleted.
- A principle can be refiled under another topic, language or framework. A project's own principle
  moved into the library still reaches that project: it is picked unless the project takes the target
  whole. Other projects' picks and exclusions stay on the principle wherever it goes.
- A project's choice is replaced whole: the sets it takes whole, the single principles it picks from
  the others, and those it leaves out of a whole one. A pick whose set is taken in the same request and
  a principle left out of a set that is not are dropped; picking or leaving out a project's own
  principle is refused.
- Deleting a set or principle in use is allowed, and the library answers who uses each so the console
  can name them first.

**What a language or a framework is recognised by.** Each may hold file patterns, and a framework
package names too, one per line and at most 2,000 characters a list
(`principle_set.file_patterns` and `package_names`, migration `121-principle-set-files`, which filled
the sets already there by their names). A set created without them takes what its name is known for
(`known_by_name`: `*.rs` for Rust, `axum` for Axum under Rust), in the console, in a session's write and
in an import alike. A pattern that cannot be read, a package name on a language and either list on General
are refused; a change keeps a list it leaves out and an empty one clears it, and a framework moved to be a
language drops its package names. `sets_holding` takes the sets and one file, its path from the root of
the repository and its text when there is one, and answers which it belongs to:

- A language holds the files that match one of its patterns, and every file when it has none. A pattern
  without a slash matches the file's name in any folder, one with a slash the path.
- A framework is looked for only in the files of its language. It holds one that matches a pattern of
  its own or whose text names one of its packages as a whole word, and every file of its language when
  it has neither list. A file with no text is matched by its path alone.
- General and a project's own principles are never matched, because they load for every task.

**What a step names.** A step carries the languages and frameworks its work touches
(`task_principle_set`). Each is written as its language, `Rust`, or as its language and framework,
`Rust/Axum`, and compared whole and ignoring case with the sets the project follows. A framework
written alone stands when only one set has that name, `General` is accepted and not kept because it
always loads, and any other name is refused with the names to choose from. The list is saved with the
step: an edit that gives one replaces it, one that does not keeps it. In the console an open or draft
step edits it beside its skills (`PATCH /api/steps/{id}` with `principles`); a running, claimed or done
step shows it and refuses the edit (`409`). The files and packages a set is recognised by are edited in
the dialog that names it, where a pattern the server cannot read is shown beside the field.

On a project that follows a language or a framework, a step a session adds (`rekall_propose_step`,
`rekall_propose_flow`, `rekall_replan`, `rekall_create_task`, drafts included) has to carry the list,
empty for a step that writes no code. Otherwise core refuses the whole call, naming the steps without
it, and writes nothing. A step a person adds, a graph laid on a task and an edit of a step ask for
nothing.

**Loading what was not named.** `rekall_load_principles` adds names to one step, or to a task with no
steps, and answers with those principles whole, the language of a framework included unless the step
already brings it. Without `step` it takes the running step, else the first open one. It never removes
a name, refuses an unknown one with the names to choose from, and refuses a claimed or done step. The
write is `PrincipleLoadService` in the `step` domain; `TaskPrincipleService` opens its transaction and,
where no step holds the names, announces the task, because `step` cannot use `task` without a loop.

**What a claim compares.** `PrincipleClaimService` refuses a claim (`409`) while a file it would commit
belongs to a followed language or framework that was not loaded. It applies to a step claim
(`rekall_step`) and to the wrapup that claims a task with no steps, on an auto-commit project where git
can commit; anywhere else the claim is as before. The files are the ones `AutoCommitService` would
commit, so one already changed when the work started does not count. A regular file of up to 1 MB of
text is read, never through a link; a deleted, larger or binary one is matched by its path alone, by
`sets_holding`. Loaded are General, the project's own principles and the sets named on the steps of the
claiming step's session, on a flow those on every released step, with no steps those on the task; a
named framework counts for its language. The refusal lists each missing set with up to three of its
files and the `rekall_load_principles` call that loads them. It runs before the project's checks, and
leaves the step as it was, writes no wrapup and commits nothing.

| Route | Does |
|---|---|
| `GET /api/principle-sets` | Every set with its principles, General first, then each language by name followed by its frameworks by name, with `parentId`, `general`, `filePatterns` and `packageNames`; `createdAt` and `updatedAt` on each principle; `usedBy` on each set and principle names the projects that use it, and whether by taking the set whole; `leftOutBy` on a principle names the projects that leave it out |
| `POST /api/principle-sets` | Creates a language from `name` and `description`, or with `parentId` a framework of it, with `filePatterns` and `packageNames` when given, `201` |
| `PUT /api/principle-sets/{id}`, `DELETE` | Changes `name`, `description`, `filePatterns` and `packageNames`, keeping a field left out, or deletes it with its principles |
| `PUT /api/principle-sets/{id}/parent` | Moves it under the language `parentId`, or makes it a language when null |
| `GET /api/principle-topics`, `POST` | The topics in order with `id`, `name`, `hint` and `position`; a new one goes last, `201` |
| `PUT /api/principle-topics/{id}` | Changes `name` and `hint`, keeping a field left out |
| `DELETE /api/principle-topics/{id}?moveTo=` | Deletes a topic, moving its principles to `moveTo` |
| `PUT /api/principle-topics/order` | Takes `topicIds`, every topic once |
| `POST /api/principle-sets/{id}/principles` | Adds a principle from `title`, `bodyMarkdown` and `topicId`, `201` |
| `GET /api/projects/{id}/principles` | `setIds` taken whole, `principleIds` picked, `leftOutIds`, the `groups` that apply, each principle with `createdAt` and `updatedAt`, and their `totalCharacters`, counted over the texts |
| `POST /api/projects/{id}/principles` | Adds a principle of the project's own from `title`, `bodyMarkdown` and `topicId`, `201` |
| `PUT /api/projects/{id}/principles/adoption` | Replaces the choice with `setIds`, `principleIds` and `leftOutIds` |
| `GET /api/projects/{id}/principles/file` | Downloads everything the project follows as `<label>-principles.json`, the file described below |
| `POST /api/projects/{id}/principles/import/preview` | Takes `file`, the text of a principles file, and answers what importing it would do; writes nothing |
| `POST /api/projects/{id}/principles/import` | Takes `file` and `overwriteIds`, imports it, and answers how many principles were `added`, `rewritten` and `kept`, with the project's `principles` |
| `PUT /api/principles/{id}`, `DELETE` | Changes a principle, or files it under `topicId` or `setId`, keeping a field left out; deletes it |

A blank name or title, a principle created without `topicId`, a text over
its limit, a framework under a framework or under General and an order that does not name every topic once are `400`; a
name or title already used, renaming, moving or deleting General, a language that still holds frameworks, and a topic that still holds
principles with no `moveTo` or is the last are `409`; an unknown set, topic, principle or project is
`404`. Each write is a `principle` frame on the event stream, with the `projectId` whose own principles
or choice changed, or null when the library did.

**The principles file** carries what one project follows to another Rekall. It is written on request and
never kept, unlike the PDF and Word exports. A project that takes nothing and has no principle of its own
is `409`. The file is JSON:

| Field | Holds |
|---|---|
| `format`, `version` | `rekall-principles` and `1`, what a reader checks first |
| `project` | The `label` and `title` of the project it came from |
| `topics` | `name` and `hint` of the topics its principles use, in the library's order |
| `sources` | One entry for General and each language or framework the project uses, in library order: `language` (`General` for that one), `framework` (null on a language), `description`, `filePatterns` (not on General), `packageNames` (on a framework), `use` and `principles` (`topic`, `title`, `bodyMarkdown`, `leftOut`) |
| `own` | The project's own principles: `topic`, `title`, `bodyMarkdown` |

`use` is `WHOLE` when the project takes the whole set: every principle is there, those it leaves out
marked `leftOut`, and the source is listed even when it is empty. It is `CHOSEN` when the project picks
single principles, and only those are there. A framework names its language even when the project does not
use the language. Principles are listed by topic, then oldest first. The file holds no identifier, no date
and no other project's name, so the same state always gives the same bytes.

**Importing a principles file** adds what it brings to a project that exists, in one transaction, and
never takes away a principle the project followed.

- The text is read before anything else. Text that is not a principles file, or one with a higher
  `version`, is `400`. So is a name, title or text the tables would refuse, a title held twice in one place,
  a place or topic listed twice, and a principle under a topic the file does not list; the message names
  the place and the title. Both routes take at most 16 MB.
- Everything is matched by name, ignoring case: a topic, a language, a framework inside its language, a
  principle by its title inside its place, an own principle by its title inside the project. A principle is
  `NEW`, `SAME`, or `DIFFERENT` when the text or the topic is another.
- General in the file is General here, because both libraries have one. A framework under it is refused.
- Missing topics go after the last one, then missing languages and frameworks are created. Those already
  here keep their hint, description, recognition and place. A new set takes the lists of the file, or what
  its name is known for when the file has none. New principles keep the order of the file.
- A `DIFFERENT` principle keeps the text and topic it has here unless its id is in `overwriteIds`. An id that
  no longer differs is ignored, because the library may have changed since the preview.
- The project keeps the sets it takes whole and its picks, and gains those of the file. A principle the file
  applies is no longer left out. One the file leaves out is left out here only if the project was not already
  following it.
- The import is announced as at most two `principle` frames, one for the library if it changed and one for the
  project, whatever the number of principles.

The preview answers `projectTitle`, the `newLanguages`, `newFrameworks` and `newTopics` by name, and
`sources` and `own` with the `state` of every principle and, when it is already here, `held`: its id, text,
topic and the `otherProjects` that use it. `applyingBeyondFile` on a source taken whole counts the
principles this library holds there that the file does not and that will apply too. `principlesAfter` is how
many principles the project will follow, and `changesChoice` says whether what it takes from the library
changes, which can be true of a file with no new text.

---

## 5. Loading a context

`ContextService` is the whole of what Rekall does at read time. It resolves each anchor and
walks the associations, inside one read-only transaction, returning a materialised
`ContextRecord` tree. The tree is materialised so the MCP layer can render it without an open
session: handing entities to a renderer instead would make every field access a bet on whether
the session is still open.

The walk distinguishes by direction, not by depth:

| Direction | What is loaded | Why |
|---|---|---|
| Forward (`@ManyToOne`) | The record in full, **with its documents** | What this record depends on to be understood. Bounded by the model: a task reaches its project and stops |
| Inverse (`@OneToMany`) | Labels only, printed as anchors | What points back at this. Unbounded fan-out: a project has forty tasks |
| One-to-one (`wrapup`) | In full, in a tag of its own, ahead of the notes | Exactly one, so there is no fan-out to bound. Ahead of the notes because a session that opens on a task is asking what it does now, and the notes are the background to that answer |
| Owned collection (`task_step`) | Open and running ones with their detail (never the guide, which is for the developer), finished ones as a title | Bounded by the task and ordered, so it is not fan-out. Rendered between the description and the wrapup, which is the order the three are asked in: what is this, what is left, what did it become |
| Assigned skills (`task_skill`, `tag_skill`) | A `<skills>` block after the description: the task's, its tag's, then those of the steps still to be worked, each with its scope | Short (20 per owner) and invoked by name, so only the name and its arguments travel |

Skills follow three rules. A tag's skills are read when the context loads and never copied onto its
tasks, so editing a tag changes every task under it. An invocation, a skill's name and its arguments
together, already listed at a wider scope is not listed again, so a step that assigns the same skill
with other arguments is listed as its own, and a finished step's skills are dropped. The arguments are
free text, trimmed and capped at 300 characters (`rekall_store::skill_arguments`), one string per skill
per owner: Rekall does not model a skill's grammar, and the context prints them as `args: "..."` for
the session to pass to the Skill tool. The name is checked for its shape only
(`rekall_store::skill_name`): `rekall-console` cannot see `~/.claude`, which `rekall-infra` reads, so the
picker offers only what exists and a skill that later vanishes stays assigned and is flagged in the
console. The writes are `SkillAssignmentService` in `rekall-console`, each replacing one owner's whole
list; `rekall-mcp` can read the skills through the context and never write them.

The knowledge page editor uses the project's connection bindings for completion and renders
`[[connection:label]]` against those same bindings in Read mode.

A project's connections arrive as a `<connections>` block after its components, one line per
binding: the binding's own label, the connection's title and how to reach it. A cluster is `kubectl --context <label>` with the
binding's namespace; a GitLab instance is its URL and project path, pushed to over HTTPS through the
configured credential helper and called through `rekall-gitlab --connection <label>`; a GitHub server
is its URL and `owner/repo`, pushed to the same way and called through `rekall-github --connection
<label>`, which is how a session files an issue or opens a pull request; a Jira site is its
URL and project key, called through `rekall-jira --connection <label>` under `/rest/api/2`, which Jira Cloud
and Data Center both serve, its search named for each; a Grafana instance is its URL and, when the binding names one, its folder UID, called through `rekall-grafana --connection <label>` under `/api`. A connection with no credential
says so, so the session reports it. `ConnectionView` carries no field that could hold a credential,
the keychain account, a cluster's server or its CA. The helpers work in local Claude Code and Codex
terminals opened by Rekall. The context and the provider's Rekall command both direct the session to
use the helpers. A step laid from a deployment graph names the connection it works through on a
`Connection:` line by the labels of the
project's bindings of it (`a` or `b` when it binds it twice), and says to report one the
project no longer binds.

A project's sections arrive as a `<sections>` block after its blueprint: their titles only, in the
console's order, with a line telling the session to read the one the work touches through
`rekall_read_sections` and follow it. The bodies stay out because a project can hold many long pages
and only one matters to a given piece of work; the titles stay in because a page nobody knows exists
is never read, and a `Contributing` page is how a project's procedure for an issue, a branch and a
pull request reaches every task.

A project's principles arrive the other way round, whole, as a `<principles>` block before its
blueprint, and a task's context carries them once, with its project's record. They are rules that
hold for every piece of code, so a session that plans or writes code cannot be left to decide which
one to read, and none is ever cut: a principle is at most as long as a context shows a text whole.

A session working a task of an auto-commit project is the exception: it gets the text of General, of
the project's own principles, of the sets named for its work and of the languages of the named
frameworks, and every other set by name. The claim of such work can be checked against the files it
changed, which is why only it is narrowed. Which names count depends on the task: on a checklist, those
on the steps of the session that holds the first step still to work; on a flow, those on every step not
finished, because a route can lead to any of them; with no steps, those on the task. `task:X` and
`project:y task:X` give the same choice, and `choose_principles` makes it from what the records hold.
`<principles>` then says how many arrive out of how many and ends with a `<not-loaded>` list: one line
for each other set with its name, how many principles it holds and the files or packages it is
recognised by, after a sentence that says to load a set with `rekall_load_principles` before the first
change in its files, and to read the work first when nothing is named. `rekall_step`, moving a step that
opens a session to `running`, repeats that step's names; a session that goes on past its own steps
loads them.

A session that writes no code goes without any. `rekall_context` takes `mode`, the `/rk` word
the session was opened with or `work` for a run without one, and `SessionPurpose` turns it into one
of three cases. `plan`, `replan`, `revise` and `merge` load everything. `work`, `start` and `done`
are a work session, which loads everything too. Every other word of the command's mode table writes
no code. No word, or one that is not there, loads everything, so a caller that says nothing loses
nothing. For a session that writes no code the block is `<principles loaded="false">`: how many there
are, that none is loaded, and that the ones a change needs are read with `rekall_read_principles`
before planning or making it. The project's record carries them as `CarriedPrinciples`, whole or
counted, set where that record is built, so `task:X` and `project:y task:X` give the same block. The
console measures a task's context as a work session receives it, the narrowing included. `ProjectPrincipleService`
groups them by where they come from, general before specific: General, then each language by name followed
by its frameworks by name, then the project's own. A set the project takes whole gives every principle but
the ones it leaves out, any other the ones it picked, and a set that gives none is not there. Inside a
group they follow the order of their topics, then creation. Each element names its topic and
its language, its framework too when it has one, or says it is general or the project's own. The block opens by
telling the session to follow every one, that the more specific wins where two disagree, and to ask
where one contradicts the task, a step or the repository's instructions.

Scalars are rendered as bullets and bodies as tags, which is why a description is a `<description>` block rather than a `description` bullet. It is a document, with headings, lists and a scope section, and a document inlined into a list item stops being one: every line after the first falls outside the bullet, and its own headings outrank the record's.

That distinction is why the two-anchor form exists. `/rk project:vega` loads the project and
lists its tasks as anchors; naming the task as a second anchor is how you narrow to one.

A note arrives with the task it belongs to, in full or, when the person marked it so, as a title,
a line and an anchor the session loads on request. Knowledge several tasks need belongs in the
project's sections or components, which are shared by construction, not in a note.
