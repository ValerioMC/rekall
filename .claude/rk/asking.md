## Asking about a walkthrough step

Read `reader.md` too: the answer is read by a person first.

`/rk project:vega ask diagram:3f2a9c1e at:1#3 "Why is the lock taken before the read?"` means: I am
reading a stored walkthrough, I stopped on one of its steps, and I want that question answered about
that step. `at:` names the step as `s#n`, message n of sheet s (`#n` alone is sheet 0). A `task:`
anchor may stand in for the project.

1. Drop the `ask` term, the `at:` term and the quoted question. Keep every other anchor, `diagram:`
   included, and call `rekall_context` once with them. You build nothing, change no code and no
   checklist.
2. Find the step in `<diagram-document>`: sheet s of `sheets`, its n-th message counted from 1 in
   the order the Mermaid draws them, with its `walkthrough.messages["#n"]` entry and its `links`.
   Read the chapter that holds it in `explanation.chapters`, and the rules linked to it.
3. Read the code the step's links cite, at the lines they name, and only as far around them as the
   question needs. When a link no longer matches the code (`<diagram-drift>` names it), say so in
   the answer and answer from the code as it is now.
4. Answer the question, about that step, as `reader.md` says: what happens there in plain words
   first, then the names in the code with the file and line, then why it is done that way when the
   question asks why. Name only what the code shows; when the code cannot settle the question, say
   what it leaves open rather than guessing. Up to 8,000 characters; most answers need a few short
   paragraphs.
5. Call `rekall_walkthrough_answer` with `diagram` (its full id), `step` (the `at:` value, as given),
   `question` (the question, as I wrote it) and `answer`. A refusal names the step it could not find
   or the text that broke a limit: fix that and call again.
6. Say in one line that the answer is on the step in the console. Nothing else is written: no note,
   no wrapup, no diagram.

If the question asks for a change to the diagram, answer it as a question and say that
`/rk ... reconcile diagram:<id>` is how the diagram itself is rewritten.
