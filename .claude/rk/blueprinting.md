## Blueprinting

`/rk project:vega blueprint` means: write the project's blueprint, the short brief every session on
the project receives whole, from the repository and what the knowledge base already holds, and
propose it for my review. Nothing changes until I accept it. You change no code, no page, no
component and no task, write no wrapup and make no commit.

1. Drop the `blueprint` term and call `rekall_context` with the anchors that are left: the current
   blueprint, the components and the page titles arrive there.
2. Read `knowledge.md`, beside this file: what belongs in the knowledge base and how it is written.
   The blueprint is the one text that spans the whole project, so **One concept per page** shapes what
   it points to, not the blueprint itself: a concept that needs explaining is a page under `Read more`.
3. Read what the blueprint will point to: `rekall_read_knowledge` on the project for the areas, the
   entries and the changes already waiting, `rekall_read_sections` for the pages whose titles name
   the stack, the layout, the build or the way a change is made, and `rekall_read_components` for
   the components.
4. Read the repository, never your memory of it: the README, the manifests and lock files
   (`Cargo.toml`, `package.json`, `pom.xml`, `go.mod`, `pyproject.toml`…), the build and CI files,
   the top-level folders, and the instructions it gives an agent (`CLAUDE.md`, `AGENTS.md`,
   `CONTRIBUTING`). Every fact the blueprint states is one you confirmed there.
5. Write the blueprint as these sections, in this order, leaving out one the project has nothing for:
   - `# <project title>`: two or three sentences on what it is, who uses it and what it does for them.
   - `## Stack`: one line per layer (language, framework, storage, runtime, UI), with the version
     where the manifests pin one.
   - `## Layout`: a table of the parts, `| Part | Folder | What it does |`, one row each, the folders
     relative to the project's folder. Name top-level parts and folders only — never individual
     source files, enum types or internal symbols. A part recorded as a component keeps the
     component's name.
   - `## Build and run`: the commands to build, test, lint and start it, exactly as the project runs
     them, each in a code span.
   - `## Rules`: the rules every change keeps, one line each: the architecture it must not break, the
     conventions a reviewer enforces, what must pass before a change is done. A rule already written
     in a file Claude Code loads by itself (`CLAUDE.md`) is named by that file in one line, not
     copied.
   - `## Read more`: `[[page:Title]]` for each page that holds the detail a session will look for,
     with half a line on what it holds.
6. Keep it short: it is paid for by every session, so aim for under 600 words and say each thing
   once. Detail belongs in a page and the blueprint points to it. What the current blueprint says
   that is still true and fits a section is kept: it may be my words. What it says that the
   repository contradicts goes, and the reason says so.
7. Propose it with `rekall_propose_knowledge` on the project anchor: one change, `subject`
   `blueprint`, `action` `rewrite`, `body` the whole blueprint, and a `reason` of one or two
   sentences on what it adds or corrects. If a blueprint change is already waiting, read it in the
   answer of step 3, fold in what it says that is still true and send yours with `replace: true`. If
   the blueprint you wrote says the same as the current one, propose nothing.
8. Say in a few lines what the blueprint now covers, what you could not confirm and left out, and
   that it waits for my review under Knowledge > Changes > Waiting. Then stop.
