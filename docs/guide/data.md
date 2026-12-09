# Data: model, context size, backups

## Model

```
Company ──< Project ──< Task ──< Document
               │         │
               │         ├──< TaskStep ──< StepLink (a route to another step of the task)
               │         ├──< StepVisit ──> TaskStep (one entry of the flow into it)
               │         ├──1 Wrapup
               │         ├──< TokenUsage ──> TaskStep (optional)
               │         ├──> Task (its epic, optional)
               │         └──> Tag (optional)
               ├──< DeploymentGraph ──< GraphStep ──< GraphRoute
               ├──< Diagram ──> Task (the one it was generated from, optional)
               ├──< ProjectDependency
               └──< VulnerabilityExposure ──> SecurityAdvisory, Task (the fix, optional)
```

| Entity | Anchored by | Holds |
|--------|-------------|-------|
| `Company` | `name` | description, its projects |
| `Project` | `label`, unique per company | title, status, description, its tasks |
| `Task` | `label`, unique per project | title, status, kind (a task or an epic), the epic it belongs to, markdown description, a standing wrapup directive, its notes, steps, wrapup, an optional tag, when a deployment graph was laid on it and whether it is left unreleased |
| `Document` | none | title, kind, markdown body, how it loads, the task it belongs to |
| `TaskStep` | through its task | title, optional detail, state, position, the connection it reaches when a deployment graph laid it |
| `StepLink` | through its task | the step it leaves, the step it leads to, its outcome (a slug, unique per step), position. Deleted with either step |
| `StepVisit` | through its task | the step entered, its move number in the task, when it was entered and left, the outcome it left by and what it reported. The open one is where the flow stands |
| `Wrapup` | through its task | markdown body, who wrote it last. One per task |
| `WrapupVersion` | through its task | a past text of the wrapup: number, markdown body, who wrote it, when, the project's `HEAD` then. The last 20 per task, kept when the wrapup is deleted |
| `Tag` | `name`, unique | icon key, glow-colour key, the tasks currently wearing it |
| `TokenUsage` | through its task | the input, output, cache-write and cache-read tokens one provider session spent on the task or one of its steps on one UTC day. Rewritten whole each time that session's transcript is read; `transcript_scan` remembers how much of each transcript was read |
| `ProjectDependency` | through its project | ecosystem, name, exact version, the file that declares it. Unique per project, ecosystem, name and version; replaced whole by `rekall_inventory` |
| `SecurityAdvisory` | its GHSA id, unique | CVE id, summary, description, link, publication date, the packages it affects as JSON. Recorded by a scan; never deleted |
| `VulnerabilityExposure` | through its project | the advisory, the package and version it reached the project through, a session's verdict, reasoning and conclusion, the fix task. One per project and advisory; deleted with either |
| `DeploymentGraph` | id | title, description, its steps and routes, whether it is the project's release graph. Written whole; goes with its project |
| `GraphStep` | through its graph | title, optional detail, position (the first is where the flow begins), the connection it reaches, visit budget, where it was dragged on the canvas |
| `GraphRoute` | through its graph | the step it leaves, the step it leads to or none for the end, its outcome (a slug, unique per step), position |
| `Diagram` | id | title, question, sheet types and whether it plays as a walkthrough. `document_json` stores the Mermaid sheets, code links, playback data and any scenario and explanation. `commit_hash` stores the baseline when the cited files match `HEAD` at generation or relink. Deleting the project deletes the diagram. Deleting its task clears the task link |

A company is named by its name and a project by its `label`: lowercase letters, digits, `-`, `_`, `.`, no spaces, normalised on write. Renaming a project's label moves its anchor, and the editor says so before saving. A task is named by its **code**: its project's **task key** (two to four capital letters, unique across every company, set on the project and suggested from its label when left empty), a dash and its number in the project, like `RK-12`. A code names one task anywhere, so `task:RK-12` is a whole anchor. `title` is free text and changing it never breaks an anchor; changing a project's key writes its tasks' codes again, and a task moved to another project takes that project's next number. Each project's tasks are listed newest first, by number.

A project belongs to one company, a task to one project. A note belongs to exactly one task and is deleted with it, so deleting a project or company deletes its notes too. A wrapup and a step belong to exactly one task and are deleted with it. Adding an entity is a SeaORM model and a migration in `rekall-store`, not a UI action.

### Exports

A project's exports (`project_export`, one row each) and their files (`project_export_file`, the bytes of a PDF or Word file) live in the database like every other row. They are kept until deleted, go with their project, and are part of every backup and restore.

## Context size and reference notes

On the title line of a task's description, a chip estimates what `/rk project:… task:…` costs a session: the characters of the markdown it hands over and roughly how many tokens that is (3.5 characters to a token, an estimate for comparing tasks, not a bill). Under the pointer it lists the parts heaviest first: the description, the steps, the wrapup, the commits chosen for the context, each note, and the project around them. `GET /api/tasks/{id}/context-size` measures it with the same context renderer that answers `rekall_context`, so the figure is the length of what a session gets.

A note most sessions do not need can go **By reference**, switched on the note's own pane. It then travels as its title, its first line and an anchor such as `note:3f2a9c1e` (`loaded="on request"`), and a session loads the rest with `rekall_context` and that anchor only when the work asks for it. **In full** puts it back. The mode belongs to the note.

## Backups

SQLite's `VACUUM INTO` copies the open database, consistently and without stopping it, into a zip in a `backups` folder beside it, and the pictures kept in `images/` go into the same zip under their own paths, uncompressed, so a backup restores on its own. Every backup kept repeats every picture. One is taken when Rekall starts and whenever the newest is older than the interval, checked every hour; **Back up now** in **Settings > Data and backup** takes one on demand, and every restore takes one first. Only the newest are kept.

| Property | Default | Meaning |
|---|---|---|
| `rekall.backup.enabled` | `true` | Scheduled backups. **Back up now** and restores work either way |
| `rekall.backup.interval-hours` | `24` | Age of the newest backup that makes another one due |
| `rekall.backup.keep` | `10` | Backups kept, of every kind together; the oldest go first |

**Restore** on a listed backup, or **Restore from a file…** with a zip from elsewhere, replaces the whole database: the zip has to hold a Rekall SQLite database (`rekall.db`, checked by its header), what is there now is backed up first, the zip's pictures are then written into `images/`, and Rekall restarts on the restored file, migrating it forward if it came from an older version. A restore adds pictures and writes over those of the same path; one that is only on disk stays. Only entries shaped like a picture's path are taken from the zip, and a zip without pictures restores as any other. That round trip is also how a database moves to another machine: **Download** a backup here, restore it there. An in-memory database has no backups. The REST side is `GET` and `POST /api/backups`, `GET /api/backups/{name}`, `POST /api/backups/{name}/restore` and `POST /api/backups/restore` (multipart `file`, up to 1 GB, pictures included). A download reads the whole zip into memory.

## Unused pictures

A picture stays in `images/` after the text showing it is deleted. **Find unused images** in **Settings > Data and backup** searches every stored text in the background while you keep working, then lists the pictures none of them shows, with thumbnail, folder and size. **Delete** removes them for good after a confirmation, and **Cancel** drops the list. A picture written in the last 24 hours is never listed, and one a text shows again by the time you delete is kept. Rekall tells you when the search and the deletion end. How it reads and what it guards against is in [DESIGN §4.7](../DESIGN.md).

## Older databases

The schema starts from a baseline: the tables as release v0.2.x left them. A `rekall.db` written by v0.2.x is moved onto it the first time it is opened, with every row kept. A file older than v0.2.0 is refused with a message, and so is a backup of one, before it replaces anything. Open such a file once with v0.2.2, then open it here. The H2 file (`rekall.mv.db`) of the first, Java-based versions can no longer be read: import it with v0.2.2, which still has the importer.

