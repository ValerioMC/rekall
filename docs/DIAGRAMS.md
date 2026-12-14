# Diagrams

The format a session uses to answer a question about what a piece of software does. A diagram opens
on a **scenario**, the one concrete case it follows, and holds one or more **Mermaid** sheets; each
sheet can tie the elements it draws to the code that
implements them. A walkthrough also carries an **explanation**: the written answer to the question,
the rules that hold, and the chapters its sequence is read in. Rekall stores the document as it arrives and draws it with its own code. A session
never produces HTML, SVG, Vue or styling, only this document.

The types, the reader and the rules live in `rekall-diagram` (`DiagramDocument`, `DocumentCodec`,
`DocumentValidator`, `MermaidText`). Every rule below is one the validator enforces, unless it is
marked as guidance.

## The document

```json
{
  "scenario": {
    "situation": "A shopper presses Pay on the checkout page of the web shop",
    "example": "Order 42, card ending 4242, 30 EUR",
    "outcome": "The order is paid and the shopper sees receipt R-42"
  },
  "sheets": [
    {
      "title": "Checkout",
      "mermaid": "sequenceDiagram\n  participant S as OrderService\n  participant P as Payments\n  S->>+P: charge(card)\n  P-->>-S: receipt",
      "links": {
        "S": [{ "file": "src/order.rs", "startLine": 10, "endLine": 120, "symbol": "OrderService" }],
        "#1": [{ "file": "src/payment.rs", "startLine": 42, "endLine": 61, "symbol": "Payments::charge" }]
      }
    }
  ]
}
```

- A diagram holds between 1 and 8 sheets, shown as tabs in the order given.
- No other fields are accepted, at any level. A field the format does not define is refused rather
  than dropped, so a typo cannot pass silently.

| Field | Required | Meaning |
|---|---|---|
| `scenario` | yes, from a session | The case the diagram follows. See Scenario |
| `explanation` | yes, on a walkthrough from a session | The developer's answer, rules and chapters. See Explanation |
| `sheets` | yes | The sheets, each as below |

A sheet:

| Field | Required | Meaning |
|---|---|---|
| `mermaid` | yes | The Mermaid source, at most 100 000 characters. Its first line declares the type |
| `title` | no | The sheet's tab label, at most 120 characters. Without one the tab shows the type |
| `links` | no | Which elements open which code. See Links |
| `walkthrough` | no | On a sequence only: how the console plays it step by step. See Walkthroughs |

## Scenario

The scenario gives the sequence a concrete case to follow. In the walkthrough article it appears
above the chapters, after the written answer and its design rules when present.

| Field | Meaning |
|---|---|
| `situation` | Who does what and where: the screen, the command or the job that starts it |
| `example` | The concrete values of this case: the record, the input, the ids |
| `outcome` | What the person sees or gets at the end |

- Each field is required in a scenario, not blank, and at most 1 000 characters
  (`scenario.example: must not be blank`).
- A diagram a session writes through `rekall_diagram` has to carry one, static sheets included: a
  document without it is refused at `scenario`.
- A diagram imported in the console (a pasted Mermaid sheet) needs none, and one stored before
  scenarios existed still opens without one.

## Explanation

A walkthrough answers the developer's question before it draws an arrow. The console shows the
explanation beside the sequence: the answer first, then the rules, then the chapters, each of which
plays its range of messages.

```json
{
  "answer": "The Events tab asks the timeline module for one period; the module checks XMM access and turns the dates into a half-open UTC window [[chapter:1]]. It reads each source through the Data Connector a page at a time [[chapter:2]] and merges the events by time [[chapter:3]]. A source that fails leaves its lanes `unavailable` while the others load [[chapter:4]].",
  "provenance": "SA-53 · SA-57 · SA-59",
  "invariants": [
    "Events are returned ordered by (time, id).",
    { "text": "The module checks the caller's XMM access before it reads any timeline source.", "steps": ["#2"] }
  ],
  "chapters": [
    { "title": "Accept the query", "summary": "The API checks access and builds the period.", "sheet": 0, "fromMessage": 1, "toMessage": 3 },
    {
      "title": "Read each source",
      "summary": "One paging loop per source; each page becomes timeline events.",
      "sheet": 0, "fromMessage": 4, "toMessage": 39,
      "variants": [
        { "name": "Überlog", "fromMessage": 4, "toMessage": 15 },
        { "name": "Telecommands", "fromMessage": 16, "toMessage": 27 },
        { "name": "Event log", "fromMessage": 28, "toMessage": 39 }
      ],
      "differences": [
        { "topic": "Paging", "text": "Überlog pages by keyset (last event time and entry id); telecommands and the event log page by OFFSET.", "steps": ["#6", "#18", "#30"] }
      ]
    },
    { "title": "Merge the lanes", "summary": "Events from every source are sorted and each lane gets a status.", "sheet": 0, "fromMessage": 40, "toMessage": 44 },
    { "title": "When it goes wrong", "summary": "Refusals and a failing source, each raised at its own step.", "sheet": 0, "fromMessage": 45, "toMessage": 49, "kind": "failure" }
  ],
  "terms": [{ "term": "DFP", "aliases": ["data platform"], "definition": "The data platform the connector services query through Trino." }],
  "objects": [
    { "name": "TimelineQuery", "what": "The period and lanes the Events tab asks for.", "example": "from 2026-04-25, to 2026-04-25, every lane", "runtime": "timeline module", "createdAt": "#2", "usedAt": ["#3"] },
    { "name": "Period", "what": "The half-open UTC window every source is read over.", "createdAt": "#4", "usedAt": ["#6", "#18", "#30"] }
  ]
}
```

Every field below other than `answer` and `chapters` is optional and is left out of the stored form
when empty. A document written before any of them existed stays valid and is written back unchanged.

| Field | Required | Meaning |
|---|---|---|
| `answer` | yes | The direct answer to the question, in prose: what the mechanism does, which part owns which decision, and why it is split that way. Not blank, at most 4 000 characters. It may link a paragraph to its chapter with `[[chapter:N]]`, N counted from 1; each has to name an existing chapter |
| `provenance` | no | One line of task history (`SA-53 · SA-57 · SA-59`), shown under the question rather than in the answer. Not blank, at most 300 characters |
| `invariants` | no | Up to 8 rules that hold across the feature. A rule is a string, or `{ "text", "steps" }` naming 1 to 6 step references where it is enforced. The text is not blank and at most 400 characters |
| `chapters` | yes, from a session | Up to 12 stages, in reading order, each as below |
| `terms` | no | Up to 40 domain words, each as below |
| `objects` | no | Up to 20 values the request creates or carries, each as below |

A **step reference** points at one message of a walkthrough: `#n` for message n of sheet 0, `s#n` for
message n of sheet s (`2#3`). Both numbers are decimal, n counts from 1, and sheet s has to be a
sequence that sends at least n messages.

A chapter:

| Field | Meaning |
|---|---|
| `title` | The stage, as a developer would name it. Not blank, at most 160 characters |
| `summary` | What this stage decides and why, not blank and at most 1 000 characters |
| `sheet` | The index in `sheets` (counted from 0) of the sequence sheet it plays on. Default 0 |
| `fromMessage`, `toMessage` | The contiguous range of messages it groups, numbered as `#n` links are: from 1, `toMessage` not before `fromMessage` and not past the sheet's last message |
| `kind` | `"failure"` for a chapter that plays what goes wrong (refusals, a failing source). Left out, the chapter tells the story. A failure chapter comes after every story chapter of the same sheet |
| `variants` | None, or 2 to 6 ranges of the chapter that follow one pattern (one per data source), so the chapter is told once with a switch between them. Each is `{ "name", "fromMessage", "toMessage" }`: the name not blank and at most 60 characters, the range inside the chapter's own range. Ranges do not overlap and all have the same length, so the k-th message of each is the same step |
| `differences` | Only beside `variants`: up to 8 `{ "topic", "text", "steps" }` saying what sets the variants apart. The topic is not blank and at most 60 characters, the text not blank and at most 400, and `steps` holds up to 6 step references |

A term:

| Field | Meaning |
|---|---|
| `term` | The word as the walkthrough uses it. Not blank, at most 60 characters |
| `aliases` | Other spellings it goes by, each at most 60 characters |
| `definition` | One line saying what it means. Not blank, at most 300 characters |

A term and its aliases are unique across all terms, ignoring case.

An object:

| Field | Meaning |
|---|---|
| `name` | The type or value, as the code names it. Not blank, at most 80 characters |
| `what` | What it is for. Not blank, at most 300 characters |
| `example` | Its value in the scenario, at most 400 characters |
| `runtime` | Where it lives (the browser, a module, a connector), at most 60 characters |
| `createdAt` | The step reference that creates it |
| `usedAt` | Up to 12 step references that use it |

- A diagram a session writes through `rekall_diagram` that carries a `walkthrough` has to carry an
  `explanation` with at least one chapter: one without it is refused at `explanation`, one without
  chapters at `explanation.chapters`.
- A diagram imported in the console, and a walkthrough stored before explanations existed, open
  without one.

## Types

The first line of `mermaid` (after any front matter, `%%` comments and `%%{init}%%` directives)
declares the type. Anything else is refused.

| Type | Declared with | Drawn by | Links address |
|---|---|---|---|
| `sequence` | `sequenceDiagram` | Rekall | participants by id, messages by `#n` |
| `flowchart` | `flowchart TD`, `flowchart LR`, `graph …` | Rekall | nodes by id |
| `state` | `stateDiagram-v2`, `stateDiagram` | Rekall | states by id |
| `class` | `classDiagram` | Rekall | classes by name |
| `er` | `erDiagram` | Rekall | entities by name |
| the rest | `gantt`, `pie`, `mindmap`, `timeline`, `journey`, `quadrantChart`, `gitGraph`, `requirementDiagram`, `C4Context` and the other C4 types, `sankey-beta`, `xychart-beta`, `block-beta`, `packet-beta`, `architecture-beta`, `kanban`, `radar-beta` | Mermaid | nothing: a sheet of these types carries no `links` |

Rekall draws the first five with its own components and decides how they look, so styling
statements (`style`, `classDef`, `linkStyle`, `click`, themes) change nothing there. Of a sequence
it draws participants and actors, participant boxes, every arrow type, activations (`+`/`-` and
`activate`/`deactivate`), notes, `loop`, `alt`/`else`, `opt`, `par`/`and`, `critical`/`option`,
`break` and `rect` blocks, and `autonumber`. Of a flowchart, every node shape, edge labels, dotted
and thick edges, and subgraphs. Of a state diagram, start and end, choice, fork and join, composite
states and transition labels. Of a class diagram, members, methods, annotations and every relation
with its cardinalities. Of an ER diagram, attributes with their keys and every relationship's
cardinality.

## Links

`links` maps an element of the sheet to where it lives in the code:

- A key is an element's Mermaid **id**: the participant id in `participant S as OrderService` is
  `S`, the node id in `validate[Validate order]` is `validate`, a class or an entity is its name.
  The id has to appear in the sheet as a whole word.
- In a sequence, `#n` addresses the n-th **message**, counting every arrow from the top in order,
  the number `autonumber` prints. Notes, blocks and activations are not messages. `#n` past the
  last message is refused, and `#n` on any other type is refused.
- Each key lists 1 to 8 sources. A sheet carries at most 400 keys.

A source:

```json
{ "file": "src/order.rs", "startLine": 42, "endLine": 61, "symbol": "process_order" }
```

- `file` is required and not blank. It is relative to the project's folder (`./` and `\` are
  normalised when compared). The console reads code only inside that folder, and a path that
  leaves it is refused.
- Lines are one-based and inclusive. `startLine` 0 is refused. An `endLine` needs a `startLine`
  and cannot come before it. Without lines, the link claims the whole file.
- `symbol` names the enclosing function, method or type when there is one.
- When the project has a folder, `rekall_diagram` checks that every cited file exists there and
  that `startLine` and `endLine` are within the file. The console import checks the document format.

In the console, clicking a linked element opens its code. In a sequence it also shows the
**call tree** under it, read from the messages:

1. A solid arrow (`->>`, `->`, `-x`, `-)`) is a call from its sender to its receiver.
2. A call nests under the call its sender is currently answering, so a chain of calls becomes a
   tree. A call a participant makes to itself is a leaf: nothing nests under it.
3. A dashed arrow (`-->>`, `-->`, `--x`, `--)`) is a reply. It closes the call it answers and every
   call opened inside it.

## Walkthroughs

A sequence sheet can carry a `walkthrough`. In the workbench, the article shows the explanation,
the scenario and the current step's input and output. The sequence highlights the active call, and
the source reader opens the lines linked to that message by `#n`. The reader can step back and
forth, play the walkthrough, or step into a call that has a sheet of its own.

```json
{
  "title": "Place an order",
  "mermaid": "sequenceDiagram\n  actor U as Client\n  participant C as OrderController\n  participant S as OrderService\n  participant DB as Postgres\n  U->>+C: POST /orders\n  C->>+S: place(order)\n  S->>+DB: insert(order)\n  DB-->>-S: id\n  S-->>-C: Order\n  C-->>-U: 201 Created",
  "links": { "#2": [{ "file": "src/order/service.rs", "startLine": 40, "endLine": 72, "symbol": "OrderService::place" }] },
  "walkthrough": {
    "external": ["U", "DB"],
    "messages": {
      "#1": { "explain": "The shopper's Place order button posts the basket; the handler validates the body before anything is stored.", "input": "{ \"sku\": \"A-7\", \"qty\": 2 }" },
      "#2": { "explain": "The service owns the transaction.", "input": "Order { lines: [A-7 x 2] }", "output": "Order 42", "opens": 1 }
    }
  }
}
```

| Field | Meaning |
|---|---|
| `external` | Ids of the participants that live outside the project's code (a client, a database, an HTTP API). Each has to be a participant of the sheet |
| `messages` | `#n` to what the reader is told at that message. Only messages, by number, never participant ids |
| `loops` | `#n` to how often the scenario runs the `loop` block message n sits in: `{ "passes", "note" }`, `passes` at least 1 and `note` (what changes between passes) not blank and at most 300 characters. The key has to be a message inside a `loop` … `end` block of this sheet |

The SA-53 telecommand source fetches 2,624 rows 1,000 at a time, so its paging loop says so:

```json
"loops": { "#18": { "passes": 3, "note": "1,000 + 1,000 + 624 rows; offset 0, 1,000, 2,000" } }
```

A dashed reply that only carries a value back needs no entry: its value belongs in the call's
`output`, and the console does not stop on it. A reply gets an entry when it explains a branch or a
refusal of its own.

A message entry holds at least one of:

| Field | Meaning |
|---|---|
| `explain` | What happens at this step and why, at most 1 000 characters |
| `input` | What the call receives, at most 2 000 characters |
| `output` | What comes back, or the error raised, at most 2 000 characters |
| `opens` | The index in `sheets` (counted from 0, as `sheets[n]` in a refusal) of another sequence sheet that walks through this call. Never the sheet itself |
| `raisedAt` | On a failure branch: the step reference where the failure is raised, such as `"#2"` for a 403 the access check returns |

The console starts on the first sheet with a walkthrough, or the first sequence sheet when none
carries one. It shows the scenario first when present, then plays the steps in message order.
Write the first message as the trigger named in the scenario. The `input` and `output` use the
scenario's values. For a shopper ordering two A-7 items, that is `qty: 2` going in and order 42
coming back.

## Writing a good diagram (guidance)

- On a walkthrough, write the `explanation` before the arrows: the answer a colleague would give at
  the whiteboard, the rules a change could break, and chapters cut where a decision, a validation, a
  transaction, a security boundary or an external effect hands over to the next stage. A question
  about how a feature works covers every phase it has on sheet 0, grouped into chapters; `opens` is
  for detail a reader may skip.
- Draw the calls that carry meaning. A hop that only forwards (a controller handing its body
  straight to a service) is collapsed into the call it forwards to.
- Write the scenario first, from the code's real entry point: the screen, command or job that starts
  what the question asks about. The first sheet's first message is that trigger, and the messages
  carry the example's values (`order 42`, `qty: 2`) wherever the code makes them concrete.
- Answer the question that was asked, with one sheet for each type requested. About 6 to 12
  participants or 10 to 40 nodes reads well on a screen.
- In a sequence, participants are the components that talk: a type, a module, a service, an
  external system. Declare each one with `participant Id as Label` (or `actor` for a person) and
  link it to the type or module that implements it.
- A message is a call, labelled with what is called and with what (`charge(card)`). Link each one
  to the body of the method it calls. Give every call its reply (`-->>`) carrying what comes back,
  and use `+`/`-` activations, so the call tree nests the way the code does.
- Put branches in `alt`/`else` with the condition as the label, repetition in `loop`, and what
  happens only sometimes in `opt`.
- Break monolithic code into what it does. A 200-line function that validates, charges, stores and
  notifies is four messages or four nodes, each linked to its own line span.
- Use stable, readable ids (`orders`, `validate`), not `A`, `B`, `n17`. A revision keeps the same
  ids, so the reader's picture survives.

## Refusals

A refused document comes back with one line per broken rule, each with its path (a 400 over REST,
the tool's answer over MCP), for example:

```
The diagram breaks 2 rule(s):
sheets[0].links["#7"]: there is no message #7: the sequence sends 5
sheets[1].mermaid: the first line has to declare a Mermaid diagram type, such as `sequenceDiagram`, …
```

The walkthrough fields report at their own path in the same way, for example:

```
explanation.answer: [[chapter:9]] names no chapter: the explanation has 6, counted from 1
explanation.objects[3].createdAt: there is no step #99: sheet 0 sends 44 messages
explanation.invariants[1].steps: a rule names 1 to 6 steps that enforce it, found 7; without any, write it as plain text
explanation.chapters[2].variants[1]: covers 10 messages and variants[0] covers 12: variants are one pattern, so they are equally long
explanation.chapters[2].variants[2]: overlaps variants[1]: each message belongs to one variant
explanation.chapters[3].differences: differences set variants apart, so a chapter without `variants` has none
explanation.chapters[4].kind: a failure chapter comes after every story chapter of sheet 0, but chapters[5] tells the story after it
explanation.terms[4].term: "ool" is already named by terms[1]: terms and aliases are unique, ignoring case
sheets[0].walkthrough.loops["#3"]: message #3 is not inside a `loop` … `end` block, so it has no passes to count
```

A step reference that is not `#n` or `s#n` is refused with the expected form.

The spans are checked only once the document itself passes, and report the same way
(`sheets[0].links["S"][0].endLine: line 312 is past the end of src/order.rs (240 lines)`).

At most 50 rules are listed. Fix them all and send the whole document again: a diagram is written
whole, never patched.

## Stored

A diagram belongs to a project, whose folder its paths are relative to, and optionally names the
task it was generated for. It keeps the question it answers. The document is one JSON column
(`diagram.document_json`) beside the sheets' types (`diagram.kinds`) and whether one of them plays as
a walkthrough (`diagram.walkthrough`), written whole by
`DiagramService::write` after validation. `POST`/`PUT /api/diagrams` call it directly.
`rekall_diagram` goes through `DiagramService::write_generated`, which resolves the anchors (a
project, or a task and its project), audits the spans against the folder, and stores the diagram.
Passing `diagram` replaces that diagram in place, keeping its id and creation time.

## Notes on steps

A walkthrough step can carry notes, kept in `walkthrough_note` beside the diagram rather than in its
document, so a reconcile that rewrites the document keeps them. Each names its step as `s#n` (`#n` on
sheet 0) and stores the sheet index and the message `#n`, checked against the document when it is
written: the sheet must exist and be a sequence, and the message must be one it draws. A later
rewrite leaves the sheet index and message number intact. If the address points to a different step
after renumbering, the note appears there. If the address is absent, the console lists the note
under "Notes on steps no longer drawn".

| Author | Written by | Text |
|---|---|---|
| `PERSON` | `POST /api/diagrams/{id}/notes` (`step`, `body`); `PUT …/notes/{noteId}` rewrites its body | up to 2,000 characters |
| `SESSION` | `WalkthroughNoteService::answer`, the answer to a question a person asked about the step | the question up to 500 characters, the answer up to 8,000 |

A session's answer is never rewritten: `PUT` on one answers `409`. A person may delete any note with
`DELETE /api/diagrams/{id}/notes/{noteId}`. `GET /api/diagrams/{id}/notes` lists them in the order
they were written, and every write sends a `walkthroughNote` frame naming the diagram. The notes go
with their diagram.

A person asks about a step through a terminal opened with `mode: ASK_STEP`, `diagramId`,
`walkthroughStep` (`s#n`) and the question as `request` (up to 500 characters). The session runs
`/rk <anchors> ask diagram:<id> at:<s#n> "<question>"` (`.claude/rk/asking.md`), reads the code the
step cites and stores its answer with `rekall_walkthrough_answer`, which writes nothing else.

## Drift

`write_generated` also records the project's `HEAD` as `diagram.commit_hash`. It does so only when
every file the diagram cites reads in the working tree exactly as at `HEAD`. A diagram written over
uncommitted or untracked changes records none, because no commit holds the lines it cites.
`DiagramDriftService` measures each link against the folder and, when there is a commit, against
`git diff -U0 <commit_hash>` of the working tree:

| Kind | When |
|---|---|
| `MISSING_FILE` | The file cannot be read from the project folder |
| `MODIFIED` | A hunk replaces or inserts lines inside the span, or touches a link to a whole file |
| `OUT_OF_RANGE` | The span, after any shift, runs past the end of the file |
| `SYMBOL_MISSING` | The symbol's own name (`open_session` of `Broker::open_session`) is not in the span or the 3 lines above it |
| `SHIFTED` | Only hunks above the span moved it, and its symbol is at the new lines |

A diagram with a drifted link is `DRIFTED`. One with none is `FRESH` when a diff was read, and
`UNVERIFIED` when the diff cannot be read, including when there is no folder or baseline commit.
**Update shifted lines** (`POST /api/diagrams/{id}/relink`) moves every `SHIFTED` link and records
the new `HEAD`. It returns `409` if there are no shifted links to repair, if any link drifted
another way, or if the cited files carry uncommitted changes.

To reconcile changed code or an older walkthrough without an explanation, the console opens a
session through `POST /api/tasks/{task_id}/terminals` for a task-linked diagram or
`POST /api/projects/{project_id}/terminals` for a project diagram, with `mode: RECONCILE_DIAGRAM`
and `diagramId`. The session runs `/rk <anchors> reconcile diagram:<id>`, loads the stored document
and drift report through `rekall_context`, and sends the whole document through `rekall_diagram`
with `diagram` set to its id. The console refreshes from the `diagram` frame on `/api/steps/stream`.
See `.claude/rk/reconciling.md` for the workflow.
