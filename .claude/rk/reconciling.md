## Reconciling

Read `explaining.md` and `generating.md` too: a reconciled diagram follows their rules.

`/rk project:vega reconcile diagram:3f2a9c1e` means: the code behind a stored diagram has moved since it
was written, or the diagram is a walkthrough stored before explanations existed. Bring it back in line
with the code as it stands now and replace it in place, so the console's link to it, and my picture of
it, survive. A `task:` anchor may stand in for the project.

1. Drop the `reconcile` term. Keep every other anchor, `diagram:` included, and call `rekall_context`
   once with them. You build nothing, and no checklist changes.
2. Read what came back for the diagram:
   - its `question` and `commit`, the commit its code links were last checked at;
   - `<diagram-drift>`, one line per link that no longer matches the code, by its place in the
     document (`sheets[0].links["broker"][0]`): shifted to new lines, the code inside the span
     changed, past the end of its file, its symbol gone, or its file gone;
   - `<diagram-explanation missing="true">`, when the walkthrough still has no explanation;
   - `<diagram-document>`, the stored document whole.
3. Read what moved, not the whole repository: the files the drift names, around the lines it names,
   and `git diff <commit> -- <file>` for what changed there. Follow a function that moved or was
   renamed to where it lives now. Read further only where the change reaches a call the diagram
   shows.
4. Rewrite the document from the stored one, keeping what still holds:
   - Keep every participant, node and state id that still exists, so the picture stays recognisable.
     Drop what the code no longer does, and add what it now does.
   - Update `scenario`, the `mermaid` of each sheet, `walkthrough.messages` and `links`, so that every
     call, value and line span matches the code you read. Read the lines before you cite them.
   - A walkthrough carries an `explanation` (`answer`, `invariants`, `chapters`) as `explaining.md`
     says. Write one when it was missing. Revise it when the change alters what the answer, a rule
     or a chapter says. Re-check every chapter's `fromMessage`–`toMessage` range against the messages
     as they are now numbered.
   - Bring a walkthrough up to the current rules of `explaining.md` while you rewrite it: a short
     answer with chapter links and the history in `provenance`, rules linked to the steps that
     enforce them, `terms`, `objects`, parallel branches folded into one chapter with `variants` and
     `differences`, a failure chapter with `raisedAt`, `loops` with their passes, values written as
     `name=value` and participants grouped in `box` blocks. Add only what the code you read shows;
     never invent one to fill a field.
5. Call `rekall_diagram` with the anchors you were given (not `diagram:`), the stored `title` (or a
   better one if the subject changed), the stored `question`, the `scenario`, the `explanation` when it
   is a walkthrough, every sheet, and `diagram` set to the diagram's full id. That replaces it in place.
   If the answer is a refusal, fix every line it lists and send the whole document again.
6. Say in two or three lines what changed in the diagram and why. Then stop: no wrapup, no step, no
   commit.

The diagram records the commit it now matches only when every file it cites is committed. If the
cited files carry changes nobody has committed yet, it is stored without one and reads as unverified
until they are. Say so when it happens.
