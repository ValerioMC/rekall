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

### One concept per page

A person opens a page to understand one thing about the application. When a page holds two, neither is
easy to find or to follow.

- **The title names the concept in plain words** ("How a claim is reviewed"), never a category
  ("Rules", "Details").
- **The page opens by explaining it.** One or two sentences say what the concept is and why it exists.
  Every section after them covers an aspect of that concept and nothing else.
- **A rule comes with what it means** for the person using or changing the application: what they see,
  or what goes wrong without it. A bare list of rules is not a page.
- **Extend or add.** A new fact about the page's concept extends the page. A fact about another concept
  goes to the page that owns that one, or to a new page, and the two link with `[[page:Title]]`.
- **One concept, one page.** Two pages on the same concept are merged. A fact is told once, on the page
  that owns its concept, and other pages point there. The blueprint does not repeat a page.
- **Leave the whole page clear.** When you extend a page, the result reads well from its first line, not
  only in the lines you add. A page your work does not touch stays as it is, unless you are
  restructuring.

### How to write it

Write every page by the standard in `reader.md`, beside this file, and pitch it to `<developer>` when
the context carries one. Someone who never saw the task understands the page without opening the code.
What is particular to knowledge:

- **Principles and behaviour, not an implementation graph.** Explain what the application does, the
  rules it enforces, why it is shaped that way and how its high-level parts fit. Never list source
  files, enum types, internal symbols or database columns to explain a feature.
- **The state, never the history.** Say what is true now: no "added", "now", "previously", no dates,
  no story of a task.
- **Checked against the repository.** A step or a wrapup says what was planned or built then; the
  code says whether the behaviour, rules and operational commands still hold now. What you cannot
  confirm is left out. Never use code reading as a reason to pull file names, types or internal
  symbols into a knowledge page.
- **Addresses become Where to find it entries.** A URL, command or path a developer opens is an entry
  on its page, with its environment and the connection that reaches it, not a line buried in prose.
- **Never a credential.** No password, token, key or secret, and no address that holds one. Say which
  connection or vault holds it.
- **Obsolete goes.** A one-time setup of something already deployed, a part that is gone, a fact the
  code contradicts: propose its removal or rewrite, and say why in the reason.

### How to propose it

`rekall_propose_knowledge` records changes that wait for a person. Nothing changes until they accept.

- Read what is there first: the pages the concept touches with `rekall_read_sections`, the components
  with `rekall_read_components`, and the changes already waiting with `rekall_read_knowledge`.
- Rewrite the page that owns the concept; add a page only for a concept none owns, and name its area.
- A rewrite replaces the whole body: keep what is still true, since those may be the person's words.
- A change already waiting on the same record is merged, never doubled: send the whole merged change
  with `replace: true`. A page still waiting to be added stays an `add`.
- A new page comes before the entries on it, in the same call.
- Each change carries a `reason`, one or two sentences a person can judge it by.
- Nothing worth keeping means no change. Never pad the knowledge base.
