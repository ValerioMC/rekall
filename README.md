# Rekall

```mermaid
sequenceDiagram
    participant Console
    participant Rekall
    participant CLI as Claude Code or Codex
    Console->>Rekall: Open a task session with the chosen provider
    Rekall->>CLI: Start in the project folder with the task anchor
    CLI->>Rekall: Load the task over MCP
    Rekall-->>CLI: Return the context, checklist and notes
```

Rekall stores your projects, tasks and markdown notes and loads a task into Claude Code or Codex.

Projects, tasks and notes live in a local app. `/rk task:VG-12` loads that task, its project, its checklist and every note on it. `/rk task:VG-12 wrapup` records what the implementation is now, so the next session starts from the current state instead of reading the code back.

Source-available, not open source. See [License](#license).

## Requirements

| Tool  | Version |
|-------|---------|
| Rust  | 1.85+   |
| Node  | 22+     |
| pnpm  | 9+      |

The backend is one Rust binary, `rekall-server`, serving the console, the REST API and the MCP endpoint on one port. The database is a SQLite file (`rekall.db`) in a folder you choose on first run. No database server, Docker or cluster.

## Run

```bash
make run     # build the frontend, then start on http://localhost:47355
make build   # the above, as target/release/rekall-server, without starting it
make start   # start the binary `make build` left, no rebuild
make ui      # the frontend alone
```

`make run` and `make build` build the UI first. The frontend compiles to `rekall-ui/dist` (git-ignored) and `rekall-app` embeds it into the binary at compile time, so `rekall-server` is the only file that has to travel. `rekall.ui.dist=<folder>` serves the console from a folder instead.

Browsers can reuse hashed console assets for a year. On reload, Rekall serves the current HTML so the browser can pick up a new build.

| Service | Address                      |
|---------|------------------------------|
| UI      | `http://localhost:47355`     |
| MCP     | `http://localhost:47355/mcp` |

Port 47355 is fixed because the MCP endpoint is registered with each provider by URL, so a clash breaks the registration rather than moving the app. `SERVER_PORT` overrides it for the server, the desktop app and the tests.

### This machine only

Nothing in Rekall authenticates, and its API can open a `claude` terminal in a project folder, so the local-access guard (`rekall-app/src/security.rs`) answers only this machine. It refuses with a 403 a peer that is not loopback (another machine on the same network), a `Host` header that is not `localhost`, `127.0.0.1` or `[::1]` (a page using DNS rebinding), and an `Origin` header from another site (a page open in the same browser). The terminal's WebSocket accepts only loopback origins too. Claude Code and `curl` send no `Origin` and pass.

| Property | Default | Meaning |
|---|---|---|
| `rekall.security.remote-access` | `false` | `true` accepts other machines and their own origin. It gives up the DNS-rebinding check; only for a network you trust |

## macOS application

A disk image for Apple Silicon is published with every `v*` tag pushed on a commit of `main`.

| | |
|---|---|
| Download | [Rekall-macos-arm64.dmg](https://github.com/ValerioMC/rekall/releases/latest/download/Rekall-macos-arm64.dmg) |
| Needs | macOS 13 or later, Apple Silicon |
| Install | Drag Rekall onto Applications, then run the `xattr` command below once |

```bash
xattr -dr com.apple.quarantine /Applications/Rekall.app
```

The app is a Tauri v2 window over the same server `rekall-server` runs, on the same port, config and MCP endpoint. It checks for a newer release when it starts and installs it in place. `make install` builds the app bundle and copies it directly into `/Applications`. `make dmg` packages a disk image, and `make app` runs from that image. The release process, update flow, splash, quit guard and icons are in [docs/guide/desktop.md](docs/guide/desktop.md).

### Windows installer

Needs Rust (MSVC), the Visual C++ Build Tools, Node 22 and pnpm. From the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows-installer.ps1
```

The per-user setup is written to `target\release\bundle\nsis\Rekall_<version>_x64-setup.exe`. Options and details: [docs/guide/desktop.md](docs/guide/desktop.md#windows-installer).

## Connect a session provider

**Settings > Sessions and run queue** opens with **Both providers**: the **Session provider** (Claude Code or Codex), the **Session view** and the MCP server address they share. Below it each provider has a column with its connection, model, reasoning effort and permission setting. The models and efforts are the ones each installed CLI reports, read every time the section opens, so a new release appears without updating Rekall. **Connect Codex** registers the same MCP endpoint and installs the `$rekall` skill. The header's provider keycap names the model and effort the next session starts on, and its menu switches provider, model and effort, saved as the default Settings shows. The console header shows each available account's usage in a compact dial with its provider mark and percentage. [Session settings and limits](docs/guide/sessions.md#provider-settings)

Select the square provider key in the top bar, to the right of the search and ahead of the usage percentages, to choose **Claude Code** or **Codex**. The browser remembers the choice across tasks and screens, and Settings shows the same choice. **Run here**, **Start quick task** and **Refine** use it when opening a new session. Task actions use an existing live session’s provider when one is open, and otherwise the provider the plan gives the task’s next session, which you can set per session in the Plan tab.

On macOS and Linux, either provider can use the project’s saved connections from a terminal opened with **Run here**.

### Claude Code

**Settings > Sessions and run queue** in the app registers the MCP server for every folder and installs the `/rk` command in one click, with its mode files in `~/.claude/rk/`. It also repairs a registration that points at the wrong port, carries an older command or a missing or older mode file, or is shadowed in one folder by a registration made without `--scope user`. While a registration is out of date, a warning triangle sits on the Settings key in the top bar until Repair is run.

At startup the server rewrites the `/rk` command and mode files by itself when they are older than the ones it ships, in the background and without delaying readiness. Only those files are touched: a wrong port or a folder-scoped registration still waits for Repair, and nothing runs when Claude Code is not installed or Rekall is not registered. `GET /api/settings/claude/commands-update` answers `IDLE`, `UPDATING`, `UPDATED` or `FAILED` with a `reason`. While it answers `UPDATING` the console polls it and shows `rk commands updating` with a spinner in the dock and in Settings, in place of the out-of-date warning and Repair.

From a terminal:

```bash
make mcp-add    # claude mcp add --scope user --transport http rekall http://localhost:47355/mcp
make mcp-check  # verify the endpoint answers
cp .claude/commands/rk.md ~/.claude/commands/rk.md
mkdir -p ~/.claude/rk && cp .claude/rk/*.md ~/.claude/rk/
```

`--scope user` registers the server for every directory. Without it, `/rk` works only in the directory `claude mcp add` ran from. Restart any open session, then:

```
/rk task:VG-12
```

Open a task from its title or leading chevron in the project list. **Edit task** in the header and the row's pencil open the same editor. The row's trash button asks for confirmation before deleting.

**Fix wording** and **Restructure**, a split button on the description pane beside the Write/Read toggle, have a session rewrite the task's description with `/rk … rewrite fix` or `rewrite restructure` (see the table below). It is disabled while the description is blank or has unsaved changes. When the new text arrives an **Undo** puts the old one back; Rekall keeps no history, so that text is held in the console window only and is gone once you edit, leave the task or close the console.

**Open in terminal**, on a task, hands the selected provider to your own terminal app in the project’s folder with the task already loading. Set the folder in the **Folder** field of the project page's **Settings** tab, under **Repository**. The terminal is iTerm2 when installed, Terminal.app otherwise. The provider uses its saved permission settings from **Settings > Sessions and run queue**. This button works only inside the desktop app. **Run here** opens the configured provider and view inside the app. **More ways to run** and the Decisions tab’s **Refine** let you choose Claude Code or Codex for a single launch; see [Terminals](docs/guide/sessions.md) and its [Chat view](docs/guide/sessions.md#chat-view).

## Anchor syntax

An anchor is `entity:value`, where the entity is `company`, `project` or `task` and the value is the record's **label** (its `name` for a company). Label rules are in [Data](docs/guide/data.md#model).

| Form | Meaning |
|------|---------|
| `/rk task:VG-12` | The project and that task, both in full |
| `/rk project:vega` | The project, plus its tasks as a list of anchors |
| `/rk vega report-builder` | Positional. Works while each term matches one record |
| `/rk task:"report builder"` | Quote a value containing spaces |
| `/rk … wrapup` | Write the task's wrapup instead of loading it |
| `/rk … note "what to keep"` | Write a note on the task, then stop |
| `/rk task:VG-12 enrich` / `step:3 enrich` | Distil the durable principles, behaviour and high-level design the task, or one step, adds to the project's knowledge base; nothing changes until you accept |
| `/rk project:vega discuss page:<id>` | Talk one saved knowledge page over with you (`change:<id>` for a waiting proposal); the agreed wording is submitted as a change for you to accept |
| `/rk project:vega harvest` | Build the knowledge base from the executed tasks not read yet, a few at a time, distilling durable principles, behaviour and high-level design for you to review |
| `/rk … section "Deployment" "how we ship"` | Write a titled functional page on the task's project, or rewrite the one with that title |
| `/rk project:<label> components` | Read the project's folders and record each part as a component: responsibilities, module boundaries and external interfaces |
| `/rk project:<label> consolidate` | Read the pages, blueprint and components, check them against the code and propose merges, moves, removals and rewrites of implementation clutter into functional prose for you to review |
| `/rk project:<label> blueprint` | Read the repository and the knowledge base and propose the blueprint as a short high-level brief (what it is, stack, top-level layout, build and run, rules, pages to read) for you to review |
| `/rk … plan` | Propose the task's checklist, open and ready to work, with Mermaid diagrams of the solution where they help, then stop; `plan flow` proposes a flow |
| `/rk … replan ["what the plan missed"]` | Redesign the task's draft and open steps as new ready-to-work steps, bending them to the quoted message when there is one; running, claimed and done steps stay |
| `/rk … refine` | Go through the task with you before it runs and record each question, answer, correction and hold with `rekall_decision`; builds nothing |
| `/rk … discuss` | A talk you lead about the work still to do: what you agree is written to the description, decisions, notes and draft or open steps; nothing is executed |
| `/rk … rewrite fix` / `rewrite restructure` | Replace the task's description with `rekall_description`: the same text with its wording corrected, or laid out under Goal, Problem, Solution, Implementation and Out of scope (a project page titled `Task template` replaces those headings); nothing keeps the old text, then stop |
| `/rk … step:3 start` / `step:3 done` | Move a step to running / claimed; on a flow `done outcome:<name>` follows that route |
| `/rk project:vega generate kinds:sequence,state "how checkout charges"` | Store a diagram answering the request, one sheet per type |
| `/rk project:vega explain "how an order is placed"` | Store a walkthrough with a direct answer, chapters, sequence sheets and code links |
| `/rk project:vega reconcile diagram:<id>` | Load the stored diagram and its drift report, then rewrite it in place against the current code |
| `/rk project:vega inventory` | Record every dependency at its exact version |
| `/rk project:vega assess advisory:GHSA-xxxx-xxxx-xxxx` | Record whether that advisory's vulnerable code is really reached; without `advisory:`, every one not assessed yet |
| `/rk note:3f2a9c1e` | A note sent by reference, loaded in full |

An anchor brings back the record, everything it references resolved in full with their notes, what references it as anchors, and its own markdown. A note belongs to one task and arrives with it. If a bare term matches more than one record, the candidates come back and nothing loads. A task is named by its code, `RK-12`, which is unique across every project.

## MCP tools

| Tool | Access | Effect |
|------|--------|--------|
| `rekall_context` | read | Resolve anchors, return markdown, opening with the saved developer profile; `diagram:<id>` loads a stored diagram with the drift of its code links |
| `rekall_wrapup` | write | Replace one task's wrapup |
| `rekall_step` | write | Move one step: `open` to `running` to `claimed`; on a flow, a claim's `outcome` follows that route and its `report` reaches the step it leads to |
| `rekall_record_commit` | write | Log a commit of the project's repo folder, or of one component's repository, against one task or step |
| `rekall_propose_step` | write | Add one step with its `guide` (for you) and `detail` (for the session), open and ready to work (`draft: true` leaves it for a person to promote); `new_session` makes it open a fresh Claude session |
| `rekall_replan` | write | Replace a task's draft and open steps with a new checklist or flow in one transaction; running, claimed and done steps stay, and a refused plan deletes nothing |
| `rekall_delete_step` | write | Delete one draft or open step; a running, claimed or done step is refused |
| `rekall_propose_flow` | write | Add a whole flow to a task with no steps: its steps and the routes between them, open and ready to work (`draft: true` leaves them for a person to promote) |
| `rekall_read_steps` | read | Read a task's draft and open steps as stored: number, title, state, routes, guide and detail |
| `rekall_edit_step` | write | Rewrite the title, guide or detail of one draft or open step; everything else on it stays |
| `rekall_create_task` | write | Create a task or an epic in a project with a description and up to 20 steps that start open, as a checklist or a flow with its sessions (none on an epic), optionally filed under an epic |
| `rekall_join_epic` | write | File an existing task under an epic of its project, or move it from another epic |
| `rekall_description` | write | Replace the description of one task with a new text, whole; the old text is not kept and no revision opens |
| `rekall_note` | write | Write a note on one task, or rewrite one it carries by title with `replace` |
| `rekall_feedback` | write | Reply to the open entries of a task's thread, by seq; it cannot create, edit or delete an entry |
| `rekall_deviation` | write | Record where the work departed from the plan, on one task and for one step; kept apart from the notes |
| `rekall_decision` | write | Record what a person settles about a task before it runs: a question with its options, its answer, a correction, a hold; shown in the console as it is written |
| `rekall_project_section` | write | Write a titled functional markdown section on a project, in a `context` it names, or rewrite one by title with `replace`; on a project that reviews what sessions write, it waits for you |
| `rekall_read_sections` | read | List a project's sections by context and title, or read one whole with `title` |
| `rekall_read_knowledge` | read | Read a task's raw records (finished steps in full) to distil into functional knowledge, or a project's tasks still to read, beside what the knowledge base says and the changes waiting |
| `rekall_propose_knowledge` | write | Propose functional, high-level changes to a project's pages, Where to find it entries, components and blueprint; nothing changes until a person accepts them |
| `rekall_read_page_discussion` | read | Read one saved page or standalone waiting page proposal with its revision token |
| `rekall_propose_page_discussion` | write | Submit agreed functional page text for Knowledge review and return the waiting change ID |
| `rekall_component` | write | Record a folder of a project as a component: a name, a folder, a summary every context carries and a structured markdown description of its responsibilities, boundaries and external interfaces; the component with that name or folder is rewritten; on a project that reviews what sessions write, it waits for you |
| `rekall_read_components` | read | List a project's components with their summaries, or read one whole with `name` |
| `rekall_search` | read | Find a phrase in descriptions, steps, wrapups, notes, knowledge pages and Where to find it entries, optionally in one project; returns excerpts with the anchor to load with `rekall_context`, or the page to read with `rekall_read_sections` |
| `rekall_diagram` | write | Store Mermaid sheets generated for a project or one of its tasks, opened by the `scenario` they follow and, on a walkthrough, the `explanation` that answers the question, or replace a diagram by id |
| `rekall_inventory` | write | Replace a project's dependency inventory whole |
| `rekall_vulnerabilities` | read | List the advisories that reach a project, or read one whole with `advisory` |
| `rekall_assess_vulnerability` | write | Record whether an advisory really reaches a project: `affected` or `not_affected`, with reasoning and a conclusion |

There is no get or schema tool. Nothing a session creates is work until you promote it: a session writes steps open and ready to work by default (`rekall_create_task`, `rekall_propose_step`, `rekall_propose_flow`) and leaves drafts for you only when it passes `draft: true`, which `/rk … plan` does not; a created task starts `TODO`. `rekall_step` refuses `done`; that state is set by hand in the console. `rekall_note` and `rekall_project_section` refuse a title already used unless `replace: true`, and neither can rename, reorder or delete. `rekall_step` (on `claimed`) and `rekall_wrapup` take an optional `commit_message`, used only on a project that commits on claim. Every parameter is in [docs/guide/mcp-tools.md](docs/guide/mcp-tools.md), the reasons in [docs/design/mcp.md](docs/design/mcp.md) and [docs/design/write-safety.md](docs/design/write-safety.md).

## What Rekall does

The guides describe each area as it behaves today, with its REST routes and properties.

| Area | What it covers | Guide |
|---|---|---|
| Wrapup | One state per task, rewritten whole each session; notes a session writes | [workflow](docs/guide/workflow.md#wrapup) |
| Steps and flows | Planning, each step's guide for you and detail for the session, the developer profile sessions write for, sending back claims, and the draft, open, running, claimed and done states. Flows route between steps, limit visits and open fresh Claude sessions. The step count on an open task tab opens its Plan. | [workflow](docs/guide/workflow.md#steps) |
| Deployment graphs | A project's route from commit to running app, laid on a task | [workflow](docs/guide/workflow.md#deployment-graphs) |
| Epics | A task that gathers other tasks and passes its brief to them; converting a task with a plan turns its steps into tasks and moves their commits | [workflow](docs/guide/workflow.md#epics) |
| Commits | A ledger of commits per task or step; commit on claim | [workflow](docs/guide/workflow.md#commits) |
| Pull requests | A project that turns on **Merge through a pull request** pushes each task's branch and opens a GitHub pull request or GitLab merge request when its work is claimed, merges it with a merge commit when the task is accepted, and has a session resolve a conflict | [workflow](docs/guide/workflow.md#pull-request-flow) |
| Review | Open a waiting claim, accept it or send it back with feedback, and undo the last decision. Description revisions keep their own thread and passes. | [workflow](docs/guide/workflow.md#description-review) |
| Sessions | Claude Code and Codex in Terminal or Chat. Each session of a plan carries its own provider, and queued tasks keep their provider across restarts. The run queue can work up to four tasks at once in separate Git worktrees. | [sessions](docs/guide/sessions.md) |
| Token usage | Tokens used by Claude Code and Codex per task and step, read from each provider’s local session records | [sessions](docs/guide/sessions.md#token-usage) |
| Projects | A Knowledge tab with pages by area, Where to find it entries, components and the versions of each, scanned from worked tasks, restructured or autoconfigured by a session, with proposed changes, and when the project asks everything sessions write, waiting for review; icons; connections to GitLab, GitHub, Kubernetes, Jira, Confluence and Grafana shared across companies; a Confluence space that fills a project's description, blueprint and sections; a task manager (GitLab, GitHub or Jira) that receives the project's tasks and their pictures, and a main branch their work is merged into | [projects](docs/guide/projects.md) |
| Export | A project's blueprint, pages and components as one PDF or Word file, with their Mermaid diagrams and pictures, kept on an Exports page until deleted | [projects](docs/guide/projects.md#exporting) |
| Console | Search, notes, tags, skills, the markdown editor, timers | [console](docs/guide/console.md) |
| Report | Hours per client over a week or a month | [console](docs/guide/console.md#report) |
| Claude resources | Edit `~/.claude`: instructions, skills, commands, agents, memories, memory review | [claude-resources](docs/guide/claude-resources.md) |
| Diagrams | Mermaid diagrams linked to code, and walkthroughs the console plays | [diagrams](docs/guide/diagrams.md) |
| Security | Dependency inventory, critical advisories, assessments, fix tasks | [security](docs/guide/security.md) |
| Data | The model, context size, notes by reference, backups, unused pictures, older databases | [data](docs/guide/data.md) |

## Configuration

Properties are passed as `--name=value` arguments or as environment variables in relaxed form (`rekall.terminal.max-sessions` is `REKALL_TERMINAL_MAXSESSIONS`). All optional. Each guide lists the properties of its area (terminals, run queue, usage, updates, backups, transcripts).

| Variable | Default | Description |
|----------|---------|-------------|
| `SERVER_PORT` | `47355` | HTTP port for the UI, the API and MCP |
| `REKALL_HOME` | `~/.rekall` | Where `config.json` records the database folder |
| `REKALL_DATABASE_URL` (`rekall.database.url`, or `REKALL_DB_URL`) | the folder in `config.json` | `sqlite:<path>` to a database file, or `sqlite::memory:`, overriding the setup wizard's choice. `spring.datasource.url` is still read, with a deprecation warning |

Pictures are files in `images/` beside the database, and every backup zip holds them. **Settings > Data and backup** finds the ones no text shows, in the background, previews them and deletes them when you confirm. Notes are stored in plain text in the database file. Credentials kept in them are only as protected as the disk is. A connection's credential is never in the database: it goes to `secrets.json` under `rekall.home`, a file only its owner can read and that is not encrypted.

## Develop

```bash
make ui-dev   # Vite dev server on :5173, proxying /api and /mcp to :47355
make test     # every crate's tests, then frontend lint, types and unit tests
make lint     # clippy, as CI runs it
```

`RUST_LOG=rekall=debug make run` turns on debug logging. The `/rk` command the app installs is `.claude/commands/rk.md`, compiled into the binary. It carries the rules every call needs; each mode (`plan`, `wrapup`, `generate`...) has its own file in `.claude/rk/`, which the command tells the session to read only when the terms ask for that mode. `.claude/rk/reader.md` is not a mode: it is the contract every text saved on a task follows. Every text reads well for a person first; a step's guide explains it to the developer, pitched to the saved developer profile, and its detail instructs the session; texts for the developer follow one order (the scenario first, then what changes, the parts involved, the terms, the work). The modes that write such text point to it, and the MCP tools that write a task, a step, a note, a deviation or a decision repeat it in short at the end of their descriptions. Beside it, `.claude/rk/knowledge.md` is the contract for a project's knowledge base — durable application principles, domain behaviour, rules and high-level design rather than source file names, enum types or code wiring — referenced by every knowledge mode and repeated in short at the end of the knowledge-writing MCP tools. The frontend stack and its folders are in [docs/guide/development.md](docs/guide/development.md).

[`deploy/langfuse`](deploy/langfuse/README.md) holds an optional local Langfuse stack on Docker Compose, for looking at Claude Code's LLM traces. Rekall runs without it.

## Modules

A Cargo workspace, one crate per layer: `rekall-kernel <- rekall-store <- rekall-core <- rekall-console <- rekall-http`, with `rekall-mcp` and `rekall-infra` beside them on `rekall-core` and `rekall-app` wiring everything. [docs/DESIGN.md](docs/DESIGN.md#3-module-structure) says where a feature goes and how to add a field or a capability.

```
rekall-kernel/     RekallError, Id, Instant, the string helpers and logged best-effort cleanup every layer shares
rekall-store/      SeaORM entities and their state rules, the queries over them and the SQLite migrations, one folder per domain
rekall-diagram/    the diagram format: Mermaid sheets and their code links, JSON form and validation. No database, no UI
rekall-core/       business logic and every port: context assembly, the step and review lines, flows (routes and visits), wrapups, notes, time entries, token usage, vulnerabilities
rekall-console/    the services only the console calls, commands in and views out with no HTTP types: the catalog, notes, tags, connections, graphs, pictures, the folder listing, and the thin services over core's ports (terminals, run queue, backups, database folders, update check)
rekall-http/       Axum REST API for the UI, one folder per domain: controllers, request and response shapes, and the step event stream; `shared` holds the error body, request extractors and response helpers
rekall-mcp/        MCP server, on rekall-core and never rekall-http: six tools read, twenty-two write
rekall-infra/      everything with a process, a file, a socket or outbound HTTP behind it, each implementing a port of rekall-core and serving no route: the in-app terminal (portable-pty), the Claude Code usage meter, the run queue's worker, the transcript reader, the editor for Claude Code's own files (`~/.claude`), the database registry, backups and restores, the pictures beside the database, the restart handle, the release feed, the OS credential store and the HTTP clients
rekall-app/        rekall-server: the local-access guard, the console bundle, the supervisor; builds the infrastructure, injects it and serves everything; `rekall-server guard` serves Claude Code and Codex hooks
rekall-app/desktop the Tauri desktop app over the same server
rekall-ui/         Vue 3 + Vite frontend
```

Inside a crate the code is laid out by package: a folder per domain (`note/`, `step/`, `catalog/`), the same names in every layer crate, one public type per file named after it (`NoteService` in `note_service.rs`), and a `mod.rs` that only declares the files and re-exports their types. The rules and their exceptions are in [docs/DESIGN.md](docs/DESIGN.md#layout-inside-a-crate).

The crate boundary is what keeps the MCP server off the write paths: `CompanyService`, `ProjectService`, `TaskService` and `DocumentService` live in `rekall-console` and not in `rekall-core` because they write the catalog, and `rekall-mcp` cannot reach them. Read-only services (search, context size) and the narrow writes a session is allowed are in `rekall-core`.

## Run tests

```bash
cargo test                                            # every crate but the desktop app
cd rekall-ui && pnpm lint && pnpm typecheck && pnpm test
```

Each crate keeps its tests under `tests/`: `tests/unit/` mirrors `src/` (`rekall-core/src/search/service/search_service.rs` is tested by `rekall-core/tests/unit/search/service/search_service_tests.rs`, attached with `#[cfg(test)] #[path = "…"] mod tests;` so it can test private functions) and `tests/integration/` holds the integration suites. A new integration suite has to be declared as a `[[test]]` in the crate's `Cargo.toml`, or it never runs. The end-to-end suites in `rekall-app/tests/integration` start the whole application on a real port with a file database and drive the HTTP API, the MCP endpoint and the event stream; a stub stands in for the `claude` TUI in the terminal and run-queue tests.

`.github/workflows/check.yml` runs all of it on every pull request and every push to a branch other than `main`: clippy and `cargo test`, eslint, vue-tsc, vitest, a production build of the UI, and a build of the desktop app. `release.yml` runs only on a `v*` tag on `main`, and builds and publishes that release.

## Design

- [docs/DESIGN.md](docs/DESIGN.md) records the decisions and the reasoning, including the ones that were reversed and why, and points to the design notes by topic in `docs/design/`.
- [CLAUDE.md](CLAUDE.md) holds the code rules every change follows.
- [docs/SPECIFICATION.md](docs/SPECIFICATION.md) describes what the application is and does, entities and rules only.
- [docs/DIAGRAMS.md](docs/DIAGRAMS.md) is the diagram format.
- [docs/MEMORY.md](docs/MEMORY.md) is the memory soak of the console: what was measured, how, and why the numbers say there is no leak.

## License

Source-available, not open source. Licensed under the
[PolyForm Internal Use License 1.0.0](LICENSE): you may read the source, run the
software for your own and your company's internal business operations, and change it
for those purposes. You may not distribute it, in original or modified form.

Copyright 2026 Valerio Mario Casale.
