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
way it is, which rules I must not break, and then the path through the code. Not a trace of every
call.

1. Drop the `explain` term and the request, and call `rekall_context` with the anchors that are left.
   As in `generating.md`, you build nothing and no checklist changes.
2. Read the request for its scope before reading code. *How X works* is an overview: it spans every
   phase X has (set up, used at runtime, torn down) and wants the end-to-end story. *What happens
   when I press Y* is one path. Find the real entry point of each phase the request covers: the
   controller handler, the command, the job or the listener triggered first, and what a person does
   to trigger it. Follow the calls through the layers and read every method you are going to show.
3. Write `explanation.answer` before drawing anything: the direct answer to the question in a few
   short paragraphs of prose, pitched to `<developer>` as `reader.md` says. Say what the mechanism
   does, which parts own which decision, and why it is split that way. Name the parts by their names
   in the code. A reader who stops here has understood the feature.
4. Write `explanation.invariants`: up to 8 rules that hold across the whole feature, each one
   sentence a developer could break by accident (*"No column or prompt ever holds a raw credential:
   only the broker hands one out, to a session token"*). Only rules the code enforces or relies on;
   leave the list empty rather than restate the answer.
5. Write the `scenario` from the first trigger, as `generating.md` says: one concrete case, with the
   values it carries. The chapters follow that case.
6. Cut the story into **chapters**, the stages a developer would name (*Bind a shared connection*,
   *Open a short-lived broker session*, *Run a helper through the broker*). A chapter ends where a
   decision, a validation, a transaction, a security boundary or an external effect hands over to
   the next stage. Each chapter has a `title`, a `summary` of one to three sentences saying what that
   stage decides and why, the `sheet` it plays on (counted from 0) and the contiguous range of
   messages it groups, `fromMessage` to `toMessage`, numbered as `#n` links are. Between 2 and 6
   chapters suit most questions; at most 12.
7. Sheet 0 is the end-to-end story. It is a `sequenceDiagram` whose first message is the trigger the
   scenario names, from an `actor` or the external caller, and whose messages run through every
   chapter in order, across phases when the question spans them. Every system outside the project's
   code (a database, an HTTP API, a queue, the filesystem, a child process) is a participant of its
   own, and its id goes in `walkthrough.external`.
8. Draw the messages that carry meaning and cut the rest. Keep a call where something is decided,
   validated, written in a transaction, crosses a security boundary or reaches outside the project.
   A hop that only forwards (a controller handing its body straight to a service, a wrapper calling
   its twin) is collapsed into the call it forwards to. Label each message with the method and its
   arguments (`place(order)`) and link it by `#n` to the method's body. Draw a dashed reply where a
   value comes back, so the call tree nests, but carry the value in the call's `output`.
9. Give each kept call an entry in `walkthrough.messages` under its `#n`: `explain` says what this
   call decides and why, in one or two sentences drawn from the code, for the scenario's case;
   `input` what it receives; `output` what it returns, or the error it raises. A dashed reply gets an
   entry of its own only when it explains a branch or a refusal (a 403, a conflict, an empty result
   that stops the flow); one that only carries a value gets none, and the console does not stop on it.
10. A call whose inside branches enough to deserve a closer look gets a sequence sheet of its own,
    which starts at that call's receiver and whose title names the call. The call's entry points at
    it with `opens`, the sheet's index in `sheets`. Use it for detail a reader may skip, never to
    split the main story. Within 8 sheets; a nested sheet may carry chapters too.
11. Keep to what the code supports. `input` and `output` carry the scenario's example values as they
    are at that call (`{ sku: "A-7", qty: 2 }`, then `order 42`) wherever the code makes them
    concrete, and the type's shape only where it does not. Never show a call, a value, a rule or a
    branch you did not see.
12. Call `rekall_diagram` with the anchors, a short `title`, the request as `question`, the
    `scenario`, the `explanation` (`answer`, `invariants`, `chapters`) and every sheet. A walkthrough
    without an explanation or without chapters is refused. If the answer is a refusal, fix every line
    it lists and send the whole document again.
13. Say in two or three lines what the walkthrough answers, its chapters, and its id. Then stop: no
    wrapup, no step, no commit.
