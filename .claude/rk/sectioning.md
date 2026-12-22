## Sectioning

`/rk task:RK-12 section "Deployment" "how we ship to production"` means: write a
section named Deployment on that task's project, or rewrite the one it already has under that title.

A section is a page of the project, shown beside its blueprint in the console. A context carries only
its title, in a `<sections>` block, so it costs a line and a later session reads it with
`rekall_read_sections` when the work touches it. Use it for what is
true of the project as a whole (deployment, conventions, architecture, a glossary), never for what
one task built (that is the wrapup) or produced (that is a note).

The first quoted text is the section's title, exactly as I typed it. The second, if there is one,
says what it has to hold, in my words; it is not the section's text. Without it, the section holds
what the task or the step that asked for it describes. This is also what a step like "create a
documentation in a section named xxx" means: the name is the title, the rest of the step is the content.

1. Drop the `section` term and the quoted texts, and call `rekall_context` with the anchors that are
   left, unless that exact task is already loaded in this session.
2. Read `knowledge.md`, beside this file: what belongs in the knowledge base and how it is written.
3. Write the section from the code and from what the quoted text asks for, in markdown, to be read on
   its own by someone who was not here. Keep it at the level of application principles, behaviour,
   rules and high-level architecture — no source file names, enum types or low-level code graphs.
   The section covers the one concept its title names. If the quoted text also asks for another
   concept, write that one as a section of its own and link the two with `[[page:Title]]`.
4. Call `rekall_project_section` with those anchors, the `title` and the whole section as `body`. If
   the project already has a section under that title and this one supersedes it, pass `replace: true`.
5. Say in one line which section you wrote or rewrote, any second one included, and on which project,
   or that it waits for my review. Then stop.

`replace` overwrites the body outright (only the console restores a replaced text), so send the whole
section, not the part that changed. Without it, a title the project already uses is refused. Nothing
here renames, reorders or deletes a section, and writing one does not claim the task or a step.

A project may review what sessions write: the answer then says the section waits and nothing changed.
A change already waiting on that title is refused without `replace`, and with it yours takes its place
whole. Read it first with `rekall_read_knowledge` on the task and keep what it says that is still true.
