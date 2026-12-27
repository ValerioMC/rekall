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
    CLI->>Rekall: Write the wrapup, move a step to claimed
    Console->>Rekall: A person reviews and ticks the step done
```

Rekall stores companies, projects, tasks, checklists and notes, and loads a task into a Claude Code or Codex session with `/rk task:VG-12`. `/rk task:VG-12 wrapup` records what the implementation is now, so the next session starts from the current state instead of reading the code back.

## Decisions and limits

- One user, one machine. Nothing authenticates; the local-access guard refuses any peer, `Host` or `Origin` that is not this machine. `rekall.security.remote-access=true` lifts it, for a network you trust.
- Port `47355` is fixed because each provider registers the MCP endpoint by URL. `SERVER_PORT` overrides it.
- A session reads everything and writes a few narrow things. `done` is only a person's.
- **Principles** say how code must be written. **Library → Principles** files shared ones by topic, under **General** for rules that hold in any language, then by language and framework, and shows each as a map. In a project’s **Principles** tab General and each language and framework is not used, chosen principle by principle, or taken whole with any left out, beside the project’s own. They stay linked, so correcting one updates every project using it. A session that plans or writes code receives its project’s principles in full (up to 20,000 characters each, never cut), General first and the project’s own last, the more specific winning. A coding session on a task of an auto-commit project receives General, the project’s own and those of the languages and frameworks its steps name; the others are listed by name, and it loads the ones its work turns out to touch. Its claim is refused while a file it would commit belongs to a language or framework it never loaded. A task’s **Properties** shows what loads, by language, over a list of every set and why. An open step’s **Languages and frameworks** are changed beside it, and the file patterns and package names that tie files to each are edited with its name. One that writes no code, such as a discussion, a note or a diagram, is told how many there are and reads the ones it needs. **New principle** talks an idea over with a session beside the library and saves the text you agree on; **Follow** then takes its place whole for that project, if it does not follow it yet. You write, organise and choose principles in the console. A session can add or rewrite one when you ask it to, but cannot delete one, create a topic or change what a project uses. To take a project’s principles to another Rekall, press **Export** then **Download** in that tab, and **Import** the file in a project there: a preview shows what it brings, and a text already there stays unless you take the file’s.
- The run queue can switch providers when enabled, and queueing a task with an open unstarted planning session closes that session on confirmation before saving the entry. The usage ceiling applies at launch and claim checkpoints. Confirmed hard quota can restart unfinished work in the same folder.
- In a task chat, check the header for the active model, permission mode and connection use.
- **Voice dictation** runs on compatible Macs with macOS 27 or later. Choose Italiano (Italia) or English (US) in **Settings → Talk and dictation**, then focus a console field and click the header microphone. The header shows a live preview and confirmed phrases go into the field. **Stop** finishes the remaining audio. Apple may download the model the first time you use a language. Transcription runs on the Mac and Rekall keeps no audio files.
- **Talk** opens from a task's page, or from a project's Knowledge tab to discuss how all its pages are organized. Say what you want to change while you move around the console, point at things, and send it all to the discuss session, which answers in the same panel. A knowledge talk cannot run beside another session on the same project. It listens in the desktop app, with the limits and languages of Voice dictation. Elsewhere you type. A reload loses what you have not sent.
- **Talk sends by itself** when **Send by itself after a pause** is on in **Settings → Talk and dictation**. **Send** fills up after you stop speaking, and the message leaves when it is full. **Wait** keeps it. So do editing, typing and pointing, and then it leaves with **Send** or after you speak again. A message that could not be sent is kept and never tried again by itself.
- **Talk reads the answer aloud** when **Read the answer aloud** is on in the same place. It reads the text sentence by sentence while it arrives, and lights the sentence it is on. Each message tells the session that you are listening, so it answers in the language of the voice and opens with a few short sentences. Code, tables, pictures and web addresses stay on the screen, and so does everything after a line of `---`. The voice waits until you have finished speaking, and the microphone pauses while it reads. **Cut in**, or ⌘⇧↵, stops the voice so that you can speak, and nothing more is read until your next message. The voice also says when a request for approval is waiting. The speaker key at the top of the panel turns reading on and off.
- **Settings → Talk and dictation** also holds two options for Talk, both off at first: send what you said by itself after a pause of 1 to 5 seconds, and read the answer aloud with one of the Mac's own voices, at the speed you choose. **Play a sample** lets you hear the voice. Better voices are a free download in the settings of macOS, and appear in the list by themselves. The options are saved on this machine. A project can keep its own value of any of them, the language included, in its **Settings → Talk and dictation**: the header microphone then follows the project on screen, and Talk the project it is about.
- One binary, `rekall-server`, serves the console, the REST API and `/mcp`. The database is a SQLite file in a folder chosen on first run.
- Source-available, not open source: see [License](#license).

The reasoning behind the architecture is in [docs/DESIGN.md](docs/DESIGN.md), the code rules in [AGENTS.md](AGENTS.md).

## Requirements

Rust 1.85+, Node 22+, pnpm 9+.

## Run

```bash
make run     # build the console, then start on http://localhost:47355
make build   # the same, as target/release/rekall-server, without starting
make start   # start the binary make build left
make ui-dev  # Vite on :5173, proxying /api and /mcp to :47355
```

| Variable | Default | Meaning |
|---|---|---|
| `SERVER_PORT` | `47355` | Port of the console, the API and MCP |
| `REKALL_HOME` | `~/.rekall` | Where `config.json` records the database folder |
| `REKALL_DATABASE_URL` | the folder in `config.json` | `sqlite:<path>` or `sqlite::memory:` |

## Desktop

macOS (Apple Silicon, 13+): download [Rekall-macos-arm64.dmg](https://github.com/ValerioMC/rekall/releases/latest/download/Rekall-macos-arm64.dmg), drag it onto Applications, then once:

```bash
xattr -dr com.apple.quarantine /Applications/Rekall.app
```

Building the Mac app requires Xcode 27 or later. `make install` builds the bundle and copies it into `/Applications`; `make dmg` packages the image. Windows, from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows-installer.ps1
```

## Connect a session provider

**Run here** displays the provider that will run the task. If the next planned session specifies a provider, its mark takes precedence over the header selection.

**Settings → Providers and models** registers the MCP endpoint and installs `/rk` for Claude Code, `$rekall` for Codex and `/rekall` for Antigravity. At startup, Rekall refreshes outdated workflow files. For Codex and Antigravity, this applies when their CLI is available and the enabled registration points to this Rekall endpoint.

For Claude Code by hand, run the following commands.

```bash
make mcp-add    # claude mcp add --scope user --transport http rekall http://localhost:47355/mcp
make mcp-check
cp .claude/commands/rk.md ~/.claude/commands/rk.md
mkdir -p ~/.claude/rk && cp .claude/rk/*.md ~/.claude/rk/
```

## Review claimed work

**Claims** groups waiting work by project and task. Use **Accept step** for one claim, **Accept task** for the task’s claimed work, or press a claim’s row to open Plan. Task acceptance is available when every unfinished step has been claimed. **Knowledge** uses the same project header, and each waiting change shows why it was proposed and the task it came from.

## Review a static mockup

Enable **Static mockup review** in Project Settings → Repository. On a project with it on, any work that changes what a person sees starts with a mockup (designed with the project's design skill where it names one); plans place a mockup step before the first screen-changing step, and screen steps build from the approved files in `<mockup state="approved">`. From a task session, call `rekall_preview` with `anchors: "task:VG-12"` and one of these actions.

- `prepare` returns the draft and shared asset directories beside the instance database. Put `index.html` (HTML and CSS only; show states with radio buttons, `<details>` or `:target`) and the local assets it references in the draft. Copy shared CSS, images and fonts into each draft that uses them.
- `publish` validates the draft (refusing `<script>` elements, `on*` event handlers and `javascript:` URLs), records a `WAITING` mockup review hold on the task while **Static mockup review** is enabled (refusing session step claims, starting other steps, and stepless wrapup claims until approved), and makes **Open mockup** available in the task header on web and Desktop. The mockup uses example data and runs without the project's runtime. After publishing, the session writes no application code, claims nothing and waits, applying each browser comment to the draft and republishing to update the same tab (each accepted comment is appended to `comments.md` beside the draft). Press **OK** in the browser review bar to export the published snapshot and `comments.md` to `approved/`, lift the hold, notify the live session and stop the preview listener; sessions claim only after approval and never approve on the user's behalf.
- `stop` closes the review server and keeps the draft without lifting a waiting mockup review hold. The task header offers the same action.

## Anchors

`entity:value`, where the entity is `company`, `project` or `task` and the value is the record's label. A task is named by its code, unique across projects.

```
/rk task:VG-12                      load the task, its project, checklist and notes
/rk project:vega                    the project and its tasks as anchors
/rk project:vega discuss principle  talk a new coding principle over, then save it
/rk task:VG-12 plan                 propose a checklist or a routed flow
/rk task:VG-12 revise               work the waiting description changes
/rk task:VG-12 step:3 start         move a step to running
/rk task:VG-12 wrapup               write the wrapup
/rk task:VG-12 ask diagram:<id> at:0#3 "Why is this checked here?"
```

In a walkthrough, use **Ask about this step** to get an answer based on the cited code, or **Add a note** to pin a reminder. Both appear under the step. The [walkthrough format](docs/DIAGRAMS.md#explanation) defines chapter links, parallel branches, failure paths and other details the article can show.

The planning session chooses a checklist for a fixed sequence, including a final check. It uses routes only when a result changes the next action, such as a totals mismatch that requires repair and another import. Replacing open steps or drafts requires an explicit `replan`.

After every checklist step is claimed or done, **Run revision** defaults to **Auto**. A focused edit runs in one session. Larger changes get follow-up steps with fresh sessions where needed. **On the work** and **On the plan** remain explicit choices.

The Plan tab opens either kind on the canvas: a checklist is drawn as one forward path from Start to End, a routed flow as its saved routes. Selecting a step shows what it is for, where it leads and what the work did there; **Open full step** reads that step alone, with its guide and its brief, and Esc returns to the canvas with the step still selected. List stays one click away for reordering, drafts and sessions.

After you accept a step from Plan, its footer identifies the accepted step and offers **Reopen** while you continue reviewing.

In a knowledge page, use `[[connection:label]]` to reference one of the project's connections.

The other modes (`replan`, `refine`, `discuss`, `generate`, `enrich`, `harvest`, `components`...) are one file each in `.claude/rk/`.

## Test

```bash
make test   # cargo test, then lint, typecheck and unit tests of the console
make lint   # clippy, as CI runs it
```

## License

Source-available, not open source. Licensed under the
[PolyForm Internal Use License 1.0.0](LICENSE): you may read the source, run the
software for your own and your company's internal business operations, and change it
for those purposes. You may not distribute it, in original or modified form.

Copyright 2026 Valerio Mario Casale.
