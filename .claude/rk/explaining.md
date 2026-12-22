## Explaining

Read `generating.md` too: this mode applies its rules.

`/rk project:vega explain "how an order is placed"` means: answer a developer's question about how a
piece of the code works, and store the answer as a **walkthrough** with `rekall_diagram`. A
walkthrough is an explanation first and a diagram second: the console opens it on the question, your
written answer, the rules that hold and the chapters, with the sequence and the live code beside
them. A `task:` anchor may come too, as in `generating.md`.

The text in double quotes is the request, in my words: the functionality I want to understand. It is
not an anchor. I asked because I am about to read or change this code, so what I need is what a
colleague who knows it would tell me at the whiteboard: what the mechanism does, why it is split the
way it is, which rules I must not break, what goes wrong and how, and then the path through the code.
Not a trace of every call.

1. Drop the `explain` term and the request, and call `rekall_context` with the anchors that are left.
   As in `generating.md`, you build nothing and no checklist changes.
2. Read the request for its scope before reading code. *How X works* is an overview: it spans every
   phase X has (set up, used at runtime, torn down) and wants the end-to-end story. *What happens
   when I press Y* is one path. Find the real entry point of each phase the request covers: the
   controller handler, the command, the job or the listener triggered first, and what a person does
   to trigger it. Follow the calls through the layers and read every method you are going to show,
   the places that refuse or degrade included.
3. Write `explanation.answer` before drawing anything: the direct answer in at most about 150 words
   (1 200 characters), pitched to `<developer>` as `reader.md` says, one concept per short paragraph.
   Open with the mechanism, never with the task history. Say what it does, which parts own which
   decision, and why it is split that way: what a part does first, then its name in the code. End each paragraph with
   `[[chapter:N]]` for every chapter that expands it, N counted from 1 in `chapters` order. A reader
   who stops here has understood the feature.
4. When the context or the code shows which tasks introduced and later moved the feature, write that
   history as one line in `explanation.provenance` (`SA-53 · SA-57 · SA-59`, or a short sentence).
   It never goes in the answer.
5. Write `explanation.invariants`: up to 8 rules that hold across the whole feature, each one
   sentence a developer could break by accident. Write a rule as `{ "text": "...", "steps": ["#2"] }`
   naming the 1 to 6 steps that enforce it, so a reader can check it in the code; keep it a plain
   string only when no step you draw enforces it. Only rules the code enforces or relies on; leave the
   list empty rather than restate the answer.
6. Write `explanation.terms`: every domain word, acronym, code or status a newcomer would have to look
   up (`DFP`, `OOL`, a lane code, `not_connected`), with the other spellings it appears in as
   `aliases` and a one-line `definition` drawn from the code or its docs. Unique ignoring case, at
   most 40.
7. Write `explanation.objects`: the values the request creates and carries, in the order they are
   made (`TimelineQuery`, `Period`, … `TimelineResponse`). Each has its `name` as the code names it,
   `what` it is for, its `example` value in the scenario, the `runtime` it lives in (the browser, a
   module, an external service), `createdAt`, the step that makes it, and `usedAt`, the steps that
   use it. At most 20. A step is written `#n` on sheet 0 and `s#n` on sheet s.
8. Write the `scenario` from the first trigger, as `generating.md` says: one concrete case, with the
   values it carries. The chapters follow that case.
9. Cut the story into **chapters**, the stages a developer would name (*Bind a shared connection*,
   *Open a short-lived broker session*). A chapter ends where a decision, a validation, a transaction,
   a security boundary or an external effect hands over to the next stage. Each chapter has a
   `title`, a `summary` of one to three sentences saying what that stage decides and why, the `sheet`
   it plays on (counted from 0) and the contiguous range of messages it groups, `fromMessage` to
   `toMessage`, numbered as `#n` links are. Between 2 and 6 chapters suit most questions; at most 12.
   - **Parallel branches.** When several stretches follow one pattern (the same path once per data
     source), draw each with the same number of messages, in the same order, and give them one
     chapter with `variants`, one `{ "name", "fromMessage", "toMessage" }` per branch, 2 to 6. Write
     each step's explanation in full in the first variant; in the others write only what differs,
     and leave a message without an entry where nothing does. Add `differences`, one
     `{ "topic", "text", "steps" }` per real difference (how it pages, what it filters, what extra
     it makes), never a restatement of what is shared.
   - **What goes wrong.** After the success path, add an `alt` block at the end of sheet 0 with one
     branch per refusal or degraded result the code produces: the refusals at the boundary (an
     unauthenticated or forbidden caller, invalid input), a dependency that is not configured, a
     partial result where one part fails and the rest still loads. Each such message's entry carries
     `raisedAt`, the step where the failure is raised, and its `output` says what the caller sees.
     Group them in a last chapter with `"kind": "failure"`.
10. Sheet 0 is the end-to-end story. It is a `sequenceDiagram` whose first message is the trigger the
    scenario names, from an `actor` or the external caller, and whose messages run through every
    chapter in order, across phases when the question spans them. Every system outside the project's
    code (a database, an HTTP API, a queue, the filesystem, a child process) is a participant of its
    own, and its id goes in `walkthrough.external`. Group the participants by where they run with
    `box <label>` … `end`, one box per runtime (the browser, the module, an external service, a
    database); the label names the runtime and the security boundary when it has one
    (`box Data Connector · checks mission and PL`).
11. Draw the messages that carry meaning and cut the rest. Keep a call where something is decided,
    validated, written in a transaction, crosses a security boundary or reaches outside the project.
    A hop that only forwards (a controller handing its body straight to a service, a wrapper calling
    its twin) is collapsed into the call it forwards to. Label each message with the method and its
    arguments (`place(order)`) and link it by `#n` to the method's body. Draw a dashed reply where a
    value comes back, so the call tree nests, but carry the value in the call's `output`. Draw
    repetition as a `loop` block, and when the scenario runs it more than once give it
    `walkthrough.loops["#n"]`, n being the loop's first message, `{ "passes": 3, "note": "1,000 +
    1,000 + 624 rows; offset 0, 1,000, 2,000" }`: how many passes the case makes and what changes
    between them.
12. Give each kept call an entry in `walkthrough.messages` under its `#n`: `explain` says what this
    call decides and why, in one or two sentences drawn from the code, for the scenario's case;
    `input` what it receives; `output` what it returns, or the error it raises. Write `input` and
    `output` as fields, `name=value; name=value` (`start=2026-04-25T00:00Z; limit=1000; cursor=none`),
    so the console shows one value per line and marks what changed since the step before; a value
    that is not a record stays plain text. A dashed reply gets an entry of its own only when it
    explains a branch or a refusal (a 403, a conflict, an empty result that stops the flow); one that
    only carries a value gets none, and the console does not stop on it.
13. A call whose inside branches enough to deserve a closer look gets a sequence sheet of its own,
    which starts at that call's receiver and whose title names the call. The call's entry points at
    it with `opens`, the sheet's index in `sheets`. Use it for detail a reader may skip, never to
    split the main story. In a chapter with variants, the k-th call of each variant opens its own
    sibling sheet, drawn with the same messages. Within 8 sheets; a nested sheet may carry chapters
    too.
14. Keep to what the code supports. `input` and `output` carry the scenario's example values as they
    are at that call (`sku=A-7; qty=2`, then `order=42`) wherever the code makes them concrete, and
    the type's shape only where it does not. Never show a call, a value, a rule, a term, an object, a
    branch or a failure you did not see.
15. Call `rekall_diagram` with the anchors, a short `title`, the request as `question`, the
    `scenario`, the `explanation` (`answer`, `provenance`, `invariants`, `chapters`, `terms`,
    `objects`) and every sheet. A walkthrough without an explanation or without chapters is refused.
    If the answer is a refusal, fix every line it lists and send the whole document again.
16. Say in two or three lines what the walkthrough answers, its chapters, and its id. Then stop: no
    wrapup, no step, no commit.
