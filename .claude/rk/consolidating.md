## Consolidating

`/rk project:vega consolidate` means: restructure what the project already says (its pages and their
entries, its blueprint and its components) so that it is complete, current, said once and clear on
first reading, one concept per page. Every change is proposed for my review and nothing changes until
I accept it. You change no code, no task and no step, write no wrapup and make no commit.

1. Drop the `consolidate` term and call `rekall_context` with the anchors that are left: the blueprint
   arrives there.
2. Read `knowledge.md`, beside this file: what belongs in the knowledge base and how it is written.
3. Read all of it: `rekall_read_sections` for the list and then every page whole,
   `rekall_read_components` for every component whole, and `rekall_read_knowledge` on the project for
   the entries and the changes already waiting.
4. Check the behaviours, rules and operational commands they claim against the repository (never to
   pull code symbols into pages). What you cannot confirm stays as it is, and you say so in step 6.
5. Propose with `rekall_propose_knowledge`, on the project anchor, every change in one call with
   `restructure: true` and each change with its `reason`: I apply them to try the result, then keep or
   revert them, all of it or one change at a time. What is still true is kept: it may be my words.
   - An implementation-heavy page (one that reads like a code graph, listing source file names, enum
     types, internal classes, functions or composables, database columns or low-level wiring): rewrite
     it to state the principles, behaviour, rules and high-level design instead — keeping durable
     functional facts and my wording, and moving operational URLs, commands or paths into **Where to
     find it** entries.
   - A page that mixes concepts: rewrite it to keep one, and add a page for each of the others. Put the
     new pages before the entries placed on them, then move each **Where to find it** entry to the page
     of its concept and correct every `[[page:Title]]` link that meant a part that moved.
   - A page that is hard to read: it covers one concept, but in dense lists, with rules nobody explains
     or with names before the idea. Rewrite it whole by the standard in `reader.md`, keeping every fact
     that is still true and my wording where it is already clear. The reason says what was hard to
     follow.
   - A concept told in several pages: rewrite one to hold it all and remove the others, the reason
     saying where their text went.
   - An obsolete page (a one-time setup of something already deployed, a part that is gone): remove it.
   - A page in the wrong area: rewrite it with `area` alone.
   - An address buried in prose: an entry on its page, and the page rewritten without it.
   - A removed page takes its entries with it: move each entry to keep with an entry rewrite naming
     the surviving `page`.
   - A renamed or merged page: rewrite every page and blueprint that links to it with `[[page:Title]]`
     in the same proposal. One change waits per page, so a page that needs two corrections gets both in
     one rewrite.
   - A blueprint that repeats pages or runs long: rewrite it as the short brief, pointing to pages.
   - A component that says what is no longer true: rewrite it. One whose folder is gone: remove it.
   A page that already reads well is left alone: never rewrite for taste.
6. Say what you proposed, by kind, and what you could not check. Then stop.
