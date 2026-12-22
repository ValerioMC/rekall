## Wrapping up

`/rk task:RK-12 wrapup` means: record what that task's implementation looks
like **now**, replacing what was there.

Anything in double quotes after `wrapup` is a **directive**: what I want the wrapup to say, in my
words, not an anchor. `/rk task:RK-12 wrapup "solo il modulo di export"`.

1. Drop the `wrapup` term and the directive, and call `rekall_context` with the anchors that are
   left, so you are working from the current wrapup and notes rather than from memory of this
   session. Skip this only if you already loaded that exact task in this session and nothing has
   changed since.
2. Call `rekall_wrapup` with those same anchors and the complete new text as `body`. The anchors
   string never carries the directive.
3. Say in one line what you wrote and that it replaced what was there. If a directive left something
   out that the previous wrapup had, say what. If the task has a checklist, name the open steps this
   session finished, so I can tick them: nothing you can call will do it for you. Then stop. On a
   flow, do not ask me to tick anything: say the flow is finished and its claimed steps are waiting
   for review. When the project's context carries an `auto-approve` field, nothing waits for me:
   the claimed steps, or a task with no steps, are approved already and the answer says so.

### Knowledge

When the project's context carries `knowledge: propose` and this wrapup ends the session (on a
checklist, the one before the claim that closes it; on a flow, the final one; with no steps, the
only one), propose the session's knowledge before writing it: **At the end of a session** in
`enriching.md`.

The wrapup then names the pages that hold what the task built, under `### In the knowledge base`:

- One line per page: `[[page:Title]]`, then what it covers in a few words. List a page the task
  changed or added, and one that already explained a concept of the task.
- A change nobody has accepted yet ends with "waiting for review". `rekall_read_knowledge` lists what
  waits: check every line you keep from the current wrapup against it, and drop a new page that was
  rejected.
- Each concept keeps its own short explanation in the wrapup, because a proposal can be rejected.
- Leave the section out when the context has no `knowledge: propose`, or when no page applies.

### The directive

Without one, the wrapup is yours to write: the implementation as this session and the code leave it,
by the rule the tool states.

With one, it decides the content and you do not go past it. It can narrow the subject, dictate the
words, set the language or the length, or say what to leave out. Take it literally.

- "write only what I am telling you" means the body carries what I dictated and nothing you inferred
  from the code. What I did not mention is gone, and step 3 is where you tell me so.
- A directive that names a subject, `"solo il modulo di export"`, narrows what you write about. What
  the rest of the wrapup already says stays true and stays in, unless I said to drop it.
- It never changes the shape. Still one state and not a changelog, still the whole text in one call,
  still short enough to read on a screen. If what I dictate is phrased as a change I made, record
  what that change leaves the system as, not the making of it.

The anchors have to name exactly one task. A `project:` anchor on its own names forty and is refused.

### Steps that closed since the last one

A wrapup written after a step is finished has to account for it, and that is the whole reason to
write one there. Write the text again so it describes the system with that step's work in it. The
result is one description of the whole task, not the previous wrapup with a paragraph stuck on the
end.

You do not have to work out which ones those are. The context marks every finished step the wrapup
predates with `(finished since the wrapup was written)` and hands back its detail, which it does for
no other closed step. Those are exactly what the current text is missing, and it is often more than
the one step this session closed: a step ticked in an earlier session that never got a wrapup is
still marked, and it goes in too. Do not stop at the piece you just built.

- Yes: the piece the step built is now part of what the wrapup explains, in the section of the concept
  it belongs to, or in a new one.
- No: a section per step, a heading with the step's title on it, "then I did", anything that lets a
  reader reconstruct the order the pieces arrived in. That is a changelog, and it is what this
  replaces.

If the step's work made something the wrapup already said untrue, the old sentence goes. Keeping
both is how a wrapup starts contradicting itself.

**Write it fresh.** A wrapup does not grow. It is rewritten from the code every time. Read the current
wrapup as a list of claims to check, not as a text to extend: a sentence stays only if the code
still makes it true and it helps the developer understand the feature or the next session continue
it. Open points that are closed, decisions nobody will revisit and working notes on finished pieces
all go. The new text still
covers the whole task, not only the part you touched.

**Write the state, not the session.** The wrapup describes the system as it stands, for a reader who
was not here and does not care what it looked like before.

- Yes: what exists, what it does, why it works that way, which decisions are settled, what is still
  open, where the sharp edges are.
- No: "added", "changed", "now also", "previously", "fixed", "refactored", "before/after", anything
  dated, anything phrased as a step you took, anything that reads as a changelog entry.

If a sentence only makes sense to someone who watched the change happen, it does not belong in the
wrapup. That is what the notes are for.

**Explain what was built, then leave the working notes.** A wrapup has two readers. The developer reads
the top to understand what the task built. The next session reads the end to continue the work. Write
both by the standard in `reader.md`, whose first example is a wrapup before and after, and pitch depth
and vocabulary to `<developer>` when the context carries one.

| Part | What goes in it |
|---|---|
| Opening (no heading) | One or two sentences: what a person can do now, or what now exists |
| One `###` section per concept | The heading names the concept in plain words ("Choosing a value"). The section says what it does and why it works that way. How to use it belongs here when a person uses it: the screen, or the one command they type |
| `### In the knowledge base` | The pages that hold the task's lasting concepts, one line each, as **Knowledge** says. Omitted when there are none |
| `### For the next session` | Last, omitted when empty. Test and build commands with the folder they run from, the few entry files a change starts in, traps, unfinished, uncommitted or undeployed work, and, when a routed flow hit failures, a table of one row per failure, what fixed it and where the fix lives |

- **Which part a fact goes in.** A rule that someone using the feature would notice is a concept. A fact
  that matters only to someone changing the code is for the next session.
- **Real paths.** A file is named by its path from the repo or component root, never as a bare filename
  (never `record.py` alone).
- **No file inventory.** Never write a `### Pieces` table of internal helper files.
- **No trivia or vanity metrics.** Leave out runtime durations, output file sizes, dimensions,
  test-pass counts and internal UI micro-details (such as `aria-current`), unless an active limit or
  failure makes one a real constraint. Never write a `### Checked` table.
- **No code transcription.** Never list object fields, database columns, method signatures, parameter
  lists or a directory tree: that belongs in the code and rots within a week.

The whole text fits on one screen: about 200–400 words suits most tasks. Past 600 the tool says so,
because the text is carrying history or detail that belongs in a note.

If the tool answers that the version you replaced had been edited by hand, tell me: those were my
words, and only the Versions panel in the console still holds them.
