## Writing for a reader

**Every text you save is read by a person first, whether or not a profile is saved.** They read it
later, in the console, without your session and often without the code open. You wrote it with the code
loaded, so every sentence can be accurate and still mean nothing to them. The developer profile (below)
tunes depth and vocabulary on top of this rule. It never replaces it.

The mode that writes a text says what goes in it. This file says how every text is written, who reads
it and in what order it is laid out.

### The standard

These five rules hold for every text: a wrapup, a note, a step's guide and detail, a decision, a
deviation, a diagram, a knowledge page.

1. **One concept per section.** The heading names the concept in the reader's words ("Choosing a
   value"), never a category ("Pieces", "Details"). A sentence about another concept moves to its own
   section.
2. **Explain before you reference.** Say in plain words what the thing does and why. A route, path,
   command or type name comes after the explanation, or stays out.
3. **Let the content pick the form.** Prose for an idea, a list for parallel items, a table for a
   comparison, a `mermaid` diagram for an order of calls. Never a list of unrelated facts.
4. **Essential only.** Cut a sentence that changes nothing the reader understands, decides or does.
5. **Keep the session's notes apart.** What only a session needs goes last, under its own heading.

A wrapup that breaks them. Every line is true, and nobody learns what was built:

> - Listed from the archive for those dates: severity, logbook, group, sequence, the four stage states.
> - Fixed values: Verification. From the dictionaries, whatever the dates: Telecommand, Parameter.
> - Route: `GET /api/field-values?from=…&to=…&source=…&field=…`. Values are kept in the browser.
> - With **Filters** closed and nothing changed, no Search button shows.

The same feature, by the standard:

> You can fill in any timeline filter before searching.
>
> **Choosing a value.** Set the dates and open **Filters**. Each field lists the values it can take, and
> you can type one that is not listed.
>
> **Where the values come from.** Most are read from the archive for the chosen dates. Telecommands and
> parameters come from the mission's dictionaries, so the dates do not affect them.
>
> **When the records change.** Only when you press **Search**.

The route is not lost: it goes last, with the notes for the next session.

### Explaining to a developer is not instructing a session

A step has two texts, because it has two readers with opposite needs.

- The **guide** (`guide`, **For you** in the console) **explains** the step to the developer who
  reviews the plan and, later, the claimed work. They decide whether to trust the step, so they need
  the behaviour, why the design is cut this way, and what to look at before accepting.
- The **detail** (`detail`, **For session**) **instructs** the session that works the step. It is the
  only text a working session receives: `<steps>` carries the detail and never the guide. So it holds
  everything the session needs to build the step alone. It is still written in plain sentences a
  person can follow when they open **For session**, but it does not argue for the design or teach the
  developer: that is the guide's job.

Neither text points to the other for something it needs. A rule the session must follow is in the
detail even when the guide mentions it; a reason the developer needs is in the guide even when the
detail applies it.

### The developer

A context that opens with `<developer>` names the person who reads what you write for a developer.
Each field changes how you write, not what is true:

- `role`: the depth and the review focus. An architect wants the boundaries and the trade-off; a
  developer new to the team wants the path through the code.
- `familiar-with`: shared ground. Use it without explaining it, and borrow from it for an analogy
  where one helps (*"like a Spring `@EventListener` that fires after commit"*). Never define it from
  scratch.
- `explain-more`: what they are learning. Unpack it where the text meets it: the mechanism, the
  lifecycle, the idiom that is not obvious, in a sentence or two at the point of use.
- `preferences`: structure and language: diagrams or prose, a review checklist, how long.

Without `<developer>`, write for an experienced software engineer who reviews in the console without
the code open and has never worked in this repository: the behaviour, the reason, what to check. Do
not define what any experienced engineer knows (a transaction, a migration, a component).

Either way, a Rekall word the reader cannot guess (session, opener, draft, claimed, route, run queue)
and a word of the project's own domain are defined once per plan, in a clause where they first
appear, unless `familiar-with` names them. A text that stands alone (a note, a wrapup) defines them
once in itself.

The profile shapes every text written for the developer: the guide, notes, the question of a decision,
deviations, the wrapup, a diagram's scenario and its walkthrough. It does not trim the detail: the
session needs the same instructions whoever reviews the step.

### The order

Every text written for the developer follows this order, each part only where the text needs it: a
part the overview or an earlier guide of the plan already gave is not given again (see **Say it
once, idea first**).

1. **Scenario.** Who does what, where, with one concrete example: the screen or the command, the
   record, the values. *"In the Plan tab of RK-12 you drag step 4 above step 2; step 4 opens
   Session 2."* Not "the user reorders steps".
2. **What happens, and what changes.** What the person sees in that scenario today and what they
   will see after the work, in behaviour, not in code. For a defect, what goes wrong and what it
   costs them. When nothing visible changes (a refactor, a speed-up), say so plainly and name who
   does feel it: the developer changing that code, a test that needs a network, a call that reads
   more than it shows.
3. **The map.** The parts the scenario passes through, in the order it reaches them, one line each:
   what the part does in plain words, then its name in the code. *"the drag handler that turns a
   drop into requests (`usePlanMoves`) → the step API → ..."*. Only the parts the text needs. When
   the text has a diagram, the diagram is the map: no list of the same parts beside it.
4. **Terms.** The words defined as **The developer** says, only if the reader cannot guess them and
   no earlier text of the plan defined them.
5. **The work.** What to build or what was built, where, and how to tell it is done.

Parts 1 to 4 are what a reader without the code is missing. A fix in one function gets a one-line
scenario; a change that crosses four layers gets a paragraph and a map.

- A sentence whose subject is a type (*"`applyRelayout` writes positions..."*) belongs in the map,
  not in the opening.
- One example runs through the whole text. The values of the scenario are the ones parts 2 and 3
  follow and the ones the done-when checks.
- The scenario is what the code does, not what it probably does. Read the code before you write
  it; if you did not see a request, a refusal or a screen, it is not in the text.
- Each text stands on its own for its slice: a step names the plan's overview for the whole
  picture instead of retelling it, and says in a sentence what it adds.

### Say it once, idea first

- **Idea first.** A guide opens with one sentence: the idea the reviewer should hold, in behaviour,
  naming no type. A plan overview opens with the feature's idea in two or three sentences, then a
  table `step | what it adds`, before the use cases.
- **One owner per fact.** The overview owns the use case, the glossary and the shared map. A guide
  gives only the slice this step adds to that use case, with the same example values, and uses a term
  the overview or an earlier guide defined without defining it again. The detail owns files,
  contracts and tests and never retells the why. The diagram owns the map.
- **A budget.** A guide is about 150 words, up to 250 for a step crossing layers, not counting its
  diagram and its checks. A step with nothing to explain gets two lines.
- **Checks are not done-when.** "What to check" lists only what a person can open and see. Criteria a
  session verifies itself (a test command, a lint run) belong to the detail.
- **Lead-ins.** A guide's first paragraph starts with the bold `**The idea.**` and its checks with the
  bold `**What to check.**`, spelled exactly so: the console reads these two to show the idea first
  and the checks as a list, and a guide without them shows as plain markdown.

### A step's two texts

| The guide (for the developer) | The detail (for the session) |
|---|---|
| **The idea.** One sentence, then the slice of the scenario this step adds and what the person sees today and after it. | One sentence: what the step builds, so a person who opens **For session** knows where they are. |
| **How and why.** Only where the design is not obvious: the trade-off, the bridge for an `explain-more` area it meets. A `mermaid` diagram when the step crosses layers, with one line saying which scenario it plays. | **Files and layers.** The exact paths, the layer and domain each belongs to, the dependencies it may and may not take. |
| **What to check.** Two to four checks a person can open and see before accepting: what to open, what to do, what to see. | **Contracts.** Types and signatures, state transitions, validation and the status of each refusal, edge cases, and the rules from project pages and settled decisions that apply here. |
| | **Tests and done when.** The tests to add or change, the one command that runs only those, and done-when criteria a session can check without asking. |

The detail groups its facts under headings by concern, as the right column names them, and never runs
them together in one paragraph. A diagram goes in the guide. The detail carries one too when the session has to build that exact
shape (a lifecycle, an order of calls). A step whose piece is one function gets no diagram.

### Each kind of text

| Text | How it follows the order |
|---|---|
| A step's guide and detail | As **A step's two texts** says. |
| A note | One subject; a note about two subjects is two notes. A plan or an analysis opens with the use cases the task touches, each a short scenario, and the terms it uses. A **finding** is the steps that reproduce it (where you are, what you do, what you see), then its consequence for the person, then the code that causes it. A runbook opens with the situation it is for. |
| A deviation | Opens with the situation where the plan and the code differ, then what was planned, what was built and why. |
| The question of a decision | Covers one choice. Says the situation the choice changes and what the person would see with each answer, before the answers. |
| The wrapup | Opens with what a person can do now, explains what was built in one section per concept, and keeps commands, paths, traps and open work in a last section, **For the next session**. The state only (`wrapping-up.md`). |
| A diagram's scenario | `situation` is who does what and where, `example` the concrete values, `outcome` what they see or get at the end. |
| A walkthrough message | Its first message is the trigger the scenario names. `explain` says what happens to the example at this call; `input` and `output` carry the example's values as they are at that call, not the type's shape, wherever the code makes them concrete. |

### The check

Before you save a text for the developer, read its first paragraph as the person `<developer>`
describes, or, without one, as an experienced engineer who has never opened this repository. After
the first sentence they can state the idea, and by the first code name they know what goes wrong or
what changes. If not, rewrite the opening, not the end. Read the headings alone: each names one
concept. Then check the depth: nothing they are `familiar-with` is explained, and every `explain-more`
area the text meets is.

Before you save a detail, read it as a session that never saw yours: it can build the step, run its
tests and tell it is done from the detail alone. Then read it as the developer: every sentence says
something they can follow.

### A step, before and after

A step as it was written:

> Wire the step API and existing Pinia slice to the placement operation from step 1. Keep
> `step-order.ts` responsible for calculating the intended placement for drag, keyboard and menu
> actions. Make each action and its Undo submit one command.

A reader stops at "placement operation": which action, and what is wrong with it today? The guide of
the same step, idea first:

> **The idea.** One drag becomes one request, saved whole or not at all.
>
> In the Plan tab of RK-12 you drag step 4 above step 2. Today the console sends three requests, each
> saved as it arrives. If the second fails, the first stays, and the checklist shows a grouping you
> never asked for, with an error and no Undo.

Its detail says none of this: it names `step-order.ts`, the placement command and its refusals, and
the spec that runs them.
