## Writing knowledge

A project's knowledge base explains what the application is, how it behaves and the principles that
govern it: pages grouped in areas, the **Where to find it** entries on those pages, the components
and the blueprint (the short brief every session receives whole). It is functional and architectural
knowledge for a developer, never a graph of how the code is wired. A task's steps, notes and wrapup
hold the implementation detail and stay with the task. Every text proposed to the knowledge base
follows this file.

### What belongs there

| Belongs in the knowledge base | Stays in the code or with the task |
|---|---|
| application principles, product and domain behaviour, business rules and invariants | source file names and internal source paths (`.rs`, `.ts`, `.vue`…) |
| user and operator flows, high-level architecture, boundaries and design trade-offs | enum types and variant names, structs, classes, functions, components and composables |
| operational addresses in **Where to find it** entries: URLs, commands, paths and the connection that reaches each | database table and column schemas, internal DTO or JSON field names |
| external interfaces a developer types or invokes: CLI and `/rk` commands, URLs, environment variables, settings, external API contracts | line-level mechanics, wiring details and what the code already says plainly |
| durable rules every later change has to keep | task history: attempts, review rounds, plans, steps and which files changed |

Rare references to a high-level implementation mechanism are allowed only when a principle,
boundary or constraint cannot be stated without it — still without citing source file names or enum
types.

### How to write it

- **Principles and behaviour, not an implementation graph.** Explain what the application does, the
  rules it enforces, why it is shaped that way and how its high-level parts fit. Never list source
  files, enum types, internal symbols or database columns to explain a feature.
- **The state, never the history.** Say what is true now: no "added", "now", "previously", no dates,
  no story of a task.
- **Checked against the repository.** A step or a wrapup says what was planned or built then; the
  code says whether the behaviour, rules and operational commands still hold now. What you cannot
  confirm is left out. Never use code reading as a reason to pull file names, types or internal
  symbols into a knowledge page.
- **One fact, one place.** Extend the page that owns the subject instead of writing a second one, and
  point to it with `[[page:Title]]`. The blueprint does not repeat a page.
- **Short, clear and pitched to the reader.** Someone who never saw the task understands it without
  opening the code. When the context carries `<developer>`, pitch depth and vocabulary to that
  profile (`reader.md`). No introduction, no praise, no filler.
- **Addresses become Where to find it entries.** A URL, command or path a developer opens is an entry
  on its page, with its environment and the connection that reaches it, not a line buried in prose.
- **Never a credential.** No password, token, key or secret, and no address that holds one. Say which
  connection or vault holds it.
- **Obsolete goes.** A one-time setup of something already deployed, a part that is gone, a fact the
  code contradicts: propose its removal or rewrite, and say why in the reason.

### How to propose it

`rekall_propose_knowledge` records changes that wait for a person. Nothing changes until they accept.

- Read what is there first: the pages the subject touches with `rekall_read_sections`, the components
  with `rekall_read_components`, and the changes already waiting with `rekall_read_knowledge`.
- Rewrite the page that owns the subject; add a page only for a subject none owns, and name its area.
- A rewrite replaces the whole body: keep what is still true, since those may be the person's words.
- A change already waiting on the same record is merged, never doubled: send the whole merged change
  with `replace: true`. A page still waiting to be added stays an `add`.
- A new page comes before the entries on it, in the same call.
- Each change carries a `reason`, one or two sentences a person can judge it by.
- Nothing worth keeping means no change. Never pad the knowledge base.
