## Writing knowledge

A project's knowledge base is what it tells the developer who works on it next: pages grouped in
areas, the **Where to find it** entries on those pages, the components and the blueprint (the short
brief every session receives whole). A task's steps, notes and wrapup serve the task and are left
behind with it. What a developer needs again belongs in the knowledge base, and every text proposed
to it follows this file.

### What belongs there

| A developer needs it again | It stays with the task |
|---|---|
| where to see something running: a URL, a command, a path, and the connection that reaches it | how the work went: attempts, review rounds, failures on the way |
| how a part works and why it is built that way | the plan, its steps and what was settled for this task alone |
| how to run, configure, deploy, watch and change it | which files changed |
| a rule every later change has to keep | what the code already says plainly |

### How to write it

- **The state, never the history.** Say what is true now: no "added", "now", "previously", no dates,
  no story of a task.
- **Checked against the repository.** A step or a wrapup says what was planned or built then; the code
  says what holds now. What you cannot confirm is left out.
- **One fact, one place.** Extend the page that owns the subject instead of writing a second one, and
  point to it with `[[page:Title]]`. The blueprint does not repeat a page.
- **Short and complete, in a developer's words.** Someone who never saw the task understands it.
  Plain words first, code names after. No introduction, no praise, no filler.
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
