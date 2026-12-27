export type HelpAccess = 'read' | 'write'

export type HelpToolName =
  | 'rekall_context'
  | 'rekall_search'
  | 'rekall_read_sections'
  | 'rekall_read_knowledge'
  | 'rekall_propose_knowledge'
  | 'rekall_component'
  | 'rekall_read_components'
  | 'rekall_read_principles'
  | 'rekall_load_principles'
  | 'rekall_principle'
  | 'rekall_create_task'
  | 'rekall_join_epic'
  | 'rekall_description'
  | 'rekall_propose_step'
  | 'rekall_propose_flow'
  | 'rekall_replan'
  | 'rekall_delete_step'
  | 'rekall_read_steps'
  | 'rekall_edit_step'
  | 'rekall_step'
  | 'rekall_deviation'
  | 'rekall_wrapup'
  | 'rekall_record_commit'
  | 'rekall_note'
  | 'rekall_project_section'
  | 'rekall_feedback'
  | 'rekall_diagram'
  | 'rekall_walkthrough_answer'
  | 'rekall_inventory'
  | 'rekall_vulnerabilities'
  | 'rekall_assess_vulnerability'

export type HelpContextId =
  | 'load'
  | 'tasks'
  | 'steps'
  | 'wrapup'
  | 'notes'
  | 'principles'
  | 'markdown-references'
  | 'revisions'
  | 'diagrams'
  | 'security'
  | 'outside'

export interface HelpTool {
  readonly name: HelpToolName
  readonly access: HelpAccess
  readonly effect: string
}

export type HelpGroupId = 'loop' | 'around' | 'elsewhere'

export interface HelpCommand {
  readonly line: string
  readonly does: string
  readonly calls: readonly HelpToolName[]
}

export interface HelpExample {
  readonly title: string
  readonly prompt: string
  readonly tools: readonly HelpToolName[]
}

export interface HelpReference {
  readonly label: string
  readonly example: string
  readonly description: string
}

export interface HelpGuidance {
  readonly title: string
  readonly body: string
}

export interface HelpContext {
  readonly id: HelpContextId
  readonly group: HelpGroupId
  readonly label: string
  readonly summary: string
  readonly commandsHeading: string
  readonly commands: readonly HelpCommand[]
  readonly directTools: readonly HelpToolName[]
  readonly examples: readonly HelpExample[]
  readonly references?: readonly HelpReference[]
  readonly guidance?: readonly HelpGuidance[]
}

export const HELP_GROUPS: readonly Readonly<{ id: HelpGroupId; label: string }>[] = [
  { id: 'loop', label: 'The loop' },
  { id: 'around', label: 'Around it' },
  { id: 'elsewhere', label: 'From elsewhere' }
]

export const HELP_TOOLS: Readonly<Record<HelpToolName, HelpTool>> = {
  rekall_context: { name: 'rekall_context', access: 'read', effect: 'Resolves anchors and returns the whole working context as markdown, opening with your developer profile once you save one.' },
  rekall_search: { name: 'rekall_search', access: 'read', effect: 'Finds a phrase in descriptions, steps, wrapups, notes, knowledge pages and Where to find it entries; returns anchors and pages to read.' },
  rekall_read_sections: { name: 'rekall_read_sections', access: 'read', effect: 'Lists a project’s pages by title, or reads one whole.' },
  rekall_read_knowledge: { name: 'rekall_read_knowledge', access: 'read', effect: 'Reads a task’s raw sources to distil into functional principles, behaviour and high-level design, or a project’s tasks still to read, beside what the knowledge base says and what is waiting.' },
  rekall_propose_knowledge: { name: 'rekall_propose_knowledge', access: 'write', effect: 'Proposes functional, high-level changes to pages, entries, components and the blueprint; nothing changes until you accept.' },
  rekall_component: { name: 'rekall_component', access: 'write', effect: 'Records a folder of a project as a component: a summary and a structured description of its responsibilities, boundaries and external interfaces; one with that name or folder is rewritten. A project may keep it for your review.' },
  rekall_read_components: { name: 'rekall_read_components', access: 'read', effect: 'Lists a project’s components with their summaries, or reads one whole.' },
  rekall_read_principles: { name: 'rekall_read_principles', access: 'read', effect: 'Lists the topics and every language with its frameworks and principles, or what applies to one project, or reads one principle whole.' },
  rekall_load_principles: { name: 'rekall_load_principles', access: 'write', effect: 'Names a language or a framework on the step being worked, or on a task with no steps, and gives the session its principles. It removes no name.' },
  rekall_principle: { name: 'rekall_principle', access: 'write', effect: 'Adds a principle under a language, a framework or a project, filed under a topic, or rewrites one by its title. A language or framework it creates applies to no project until you choose it.' },
  rekall_create_task: { name: 'rekall_create_task', access: 'write', effect: 'Creates a task or an epic in a project, with its description and up to 20 steps, as a checklist or a flow.' },
  rekall_join_epic: { name: 'rekall_join_epic', access: 'write', effect: 'Files a task under an epic of its project, or moves it to another one.' },
  rekall_description: { name: 'rekall_description', access: 'write', effect: 'Replaces a task’s description whole; the old text is not kept.' },
  rekall_propose_step: { name: 'rekall_propose_step', access: 'write', effect: 'Adds one step, open and ready to work, with a guide written for you and a detail for the session.' },
  rekall_propose_flow: { name: 'rekall_propose_flow', access: 'write', effect: 'Adds a whole flow, steps and routes, to a task that has no steps; each step has a guide for you and a detail for the session.' },
  rekall_replan: { name: 'rekall_replan', access: 'write', effect: 'Replaces a task’s draft and open steps with a new plan; running, claimed and done steps stay.' },
  rekall_delete_step: { name: 'rekall_delete_step', access: 'write', effect: 'Deletes one draft or open step; a step already started is refused.' },
  rekall_read_steps: { name: 'rekall_read_steps', access: 'read', effect: 'Reads a task’s draft and open steps as typed: number, title, state, guide, detail and routes.' },
  rekall_edit_step: { name: 'rekall_edit_step', access: 'write', effect: 'Rewrites the title, guide or detail of one draft or open step; everything else on it stays.' },
  rekall_step: { name: 'rekall_step', access: 'write', effect: 'Moves a step to running or claimed. Never done: that tick is yours.' },
  rekall_deviation: { name: 'rekall_deviation', access: 'write', effect: 'Records where the work departed from the plan, for one step.' },
  rekall_wrapup: { name: 'rekall_wrapup', access: 'write', effect: 'Replaces the task’s wrapup: what the implementation looks like now.' },
  rekall_record_commit: { name: 'rekall_record_commit', access: 'write', effect: 'Logs a commit of the project’s repository against a task or a step.' },
  rekall_note: { name: 'rekall_note', access: 'write', effect: 'Writes a note on a task, or rewrites one by its title.' },
  rekall_project_section: { name: 'rekall_project_section', access: 'write', effect: 'Writes a titled functional page on the project (principles, behaviour and high-level design), or rewrites one by its title. A project may keep it for your review.' },
  rekall_feedback: { name: 'rekall_feedback', access: 'write', effect: 'Replies to the open revisions of a task’s thread; each moves to applied.' },
  rekall_diagram: { name: 'rekall_diagram', access: 'write', effect: 'Stores Mermaid sheets for a project or a task, or replaces one by id.' },
  rekall_walkthrough_answer: { name: 'rekall_walkthrough_answer', access: 'write', effect: 'Stores the answer to a question asked about one walkthrough step, under that step.' },
  rekall_inventory: { name: 'rekall_inventory', access: 'write', effect: 'Replaces a project’s dependency inventory whole.' },
  rekall_vulnerabilities: { name: 'rekall_vulnerabilities', access: 'read', effect: 'Lists the advisories that reach a project, or reads one whole.' },
  rekall_assess_vulnerability: { name: 'rekall_assess_vulnerability', access: 'write', effect: 'Records whether an advisory really reaches the project: affected or not affected.' }
}

export const HELP_CONTEXTS: readonly HelpContext[] = [
  {
    id: 'load',
    group: 'loop',
    label: 'Load',
    summary: 'Hand a session the current state of the work in one call, or find the work first.',
    commandsHeading: 'Commands',
    commands: [
      { line: '/rk task:{task}', does: 'Loads the task: description, wrapup, steps and notes. Open steps become the work.', calls: ['rekall_context'] },
      { line: '/rk project:{project}', does: 'Loads a project and waits: with no task there is no brief.', calls: ['rekall_context'] },
      { line: '/rk company:acme', does: 'Loads a company and its projects, and waits.', calls: ['rekall_context'] }
    ],
    directTools: ['rekall_search', 'rekall_read_sections'],
    examples: []
  },
  {
    id: 'tasks',
    group: 'loop',
    label: 'Tasks',
    summary: 'Start from a task, or create one. A created task starts as TODO, with its steps open.',
    commandsHeading: 'Commands',
    commands: [{ line: '/rk task:{task}', does: 'Works the task: the open steps in order, or the description when there are none.', calls: ['rekall_context'] }],
    directTools: ['rekall_create_task', 'rekall_join_epic'],
    examples: []
  },
  {
    id: 'steps',
    group: 'loop',
    label: 'Steps',
    summary: 'Plan the checklist, then move each step as it is worked. Only you tick a step done.',
    commandsHeading: 'Commands',
    commands: [
      { line: '/rk task:{task} plan', does: 'Turns the task into steps, open and ready to work. A fixed sequence becomes a checklist; routes between steps are added only where a result decides what is next. Each step explains itself to you, pitched to your developer profile, and instructs the session apart.', calls: ['rekall_propose_step', 'rekall_propose_flow'] },
      { line: '/rk task:{task} replan "also cover the csv export"', does: 'Redesigns the draft and open steps. The quoted text is what the plan missed.', calls: ['rekall_replan'] },
      { line: '/rk task:{task} discuss', does: 'A discussion you lead about the work still to do. What you agree is written to the task; nothing is executed. Talk, on the task’s page, opens the same session in a panel that follows you around the console.', calls: ['rekall_read_steps', 'rekall_edit_step', 'rekall_description'] },
      { line: '/rk task:{task} step:3 start', does: 'Marks step 3 running.', calls: ['rekall_step'] },
      { line: '/rk task:{task} step:3 done', does: 'Claims step 3 for your review. It does not tick it.', calls: ['rekall_step'] },
      { line: '/rk task:{task} step:3 done outcome:failed report:"job test: expected 1.2, got 1.3"', does: 'On a flow, claims the step with the route that happened and what was seen.', calls: ['rekall_step'] }
    ],
    directTools: ['rekall_delete_step', 'rekall_deviation'],
    examples: []
  },
  {
    id: 'wrapup',
    group: 'loop',
    label: 'Wrapup',
    summary: 'Record what the implementation is now, then bring the work home.',
    commandsHeading: 'Commands',
    commands: [
      { line: '/rk task:{task} wrapup', does: 'Replaces the wrapup with what the task’s implementation looks like now.', calls: ['rekall_wrapup'] },
      { line: '/rk task:{task} wrapup "only the export module"', does: 'The same, with a directive on what it has to say.', calls: ['rekall_wrapup'] },
      { line: '/rk task:{task} merge', does: 'An accepted task conflicts with the project’s branch: merges that branch into the task’s and resolves.', calls: [] },
      { line: '/rk task:{task} merge pull-request base:main', does: 'The task’s pull request conflicts with its base: merges the base in, resolves and pushes.', calls: [] }
    ],
    directTools: ['rekall_record_commit'],
    examples: []
  },
  {
    id: 'notes',
    group: 'around',
    label: 'Notes and pages',
    summary: 'Keep what a session produced: a note belongs to one task, a page to the whole project.',
    commandsHeading: 'Commands',
    commands: [
      { line: '/rk task:{task} note "the export formats we settled on"', does: 'Writes a note on the task, or rewrites the one it already has on that subject.', calls: ['rekall_note'] },
      { line: '/rk task:{task} section "Deployment" "how we ship to production"', does: 'Writes a project page under that title (principles, behaviour and high-level design), or rewrites the one that exists.', calls: ['rekall_project_section'] },
      { line: '/rk project:{project} components', does: 'Reads the project\'s folders and writes each part as a component: a summary and a structured description of its responsibilities, boundaries and external interfaces.', calls: ['rekall_component', 'rekall_read_components'] },
      { line: '/rk project:{project} autoconfigure', does: 'Reads the repository and stores how it is built and how it takes a change, as pages.', calls: ['rekall_project_section'] },
      { line: '/rk project:{project} consolidate', does: 'Reads the pages, the blueprint and the components, checks them against the code and proposes how to fix them: one concept per page, clearer rewrites, merges, moves and removals. Nothing changes until you accept.', calls: ['rekall_read_knowledge', 'rekall_read_sections', 'rekall_propose_knowledge'] },
      { line: '/rk project:{project} discuss knowledge', does: 'A discussion you lead about how all the pages are organized, with the tasks you mention as sources. What you agree is submitted together for review; nothing changes until you accept. Talk about all pages, on the Knowledge tab, opens the same session in a panel that follows you around the console.', calls: ['rekall_read_knowledge', 'rekall_read_sections', 'rekall_propose_knowledge'] },
      { line: '/rk project:{project} blueprint', does: 'Reads the repository and the knowledge base and proposes the blueprint as a short high-level brief: what it is, stack, top-level layout, build, rules and pages to read. Nothing changes until you accept.', calls: ['rekall_read_knowledge', 'rekall_read_sections', 'rekall_propose_knowledge'] },
      { line: '/rk task:{task} enrich', does: 'Distils the durable principles, behaviour and high-level design the task adds to the project’s knowledge base; step:3 enrich for one step.', calls: ['rekall_read_knowledge', 'rekall_propose_knowledge'] },
      { line: '/rk project:{project} harvest', does: 'Reads the executed tasks not read yet, a few at a time, and proposes the durable principles, behaviour and high-level design they add.', calls: ['rekall_read_knowledge', 'rekall_propose_knowledge'] }
    ],
    directTools: ['rekall_read_sections'],
    examples: []
  },
  {
    id: 'principles',
    group: 'around',
    label: 'Principles',
    summary:
      'Rules on how code must be written. A session that plans or writes code receives the principles its project uses in full, with no reference needed. A coding session on an auto-commit project receives only those of the work, loads others as it goes, and cannot claim while a changed file belongs to one it never loaded.',
    commandsHeading: 'Commands',
    commands: [
      {
        line: '/rk project:{project} discuss principle idea:"Keep handlers thin"',
        does: 'A discussion you lead about one new rule. The session looks for a principle that already covers it, suggests the place and the topic, and saves the text only after you agree. Add language:"Rust", framework:"Axum" or topic:"Errors" to say where it belongs. New principle, in Library → Principles, opens the same session beside the library.',
        calls: ['rekall_read_principles', 'rekall_principle']
      }
    ],
    directTools: ['rekall_read_principles', 'rekall_load_principles', 'rekall_principle'],
    examples: [
      {
        title: 'Extract and split a project’s principles',
        prompt:
          'In Rekall, read the code and instructions of project {project} and write its coding principles: what holds in any language under General, what holds for any project in its language under the language, what exists because of a framework under that framework, and what names this repository’s files or types under project {project}.',
        tools: ['rekall_read_principles', 'rekall_principle']
      }
    ],
    guidance: [
      {
        title: 'General, languages, frameworks and topics',
        body: 'Shared principles live under Library → Principles. General comes first and holds the rules that are true in any language. After it come languages such as Rust, and the frameworks of a language such as Tauri. Each principle is filed under a topic from one list, such as Modules, Errors or Testing. General and each language open as a map, with topics down the side, so you see what is written and what is empty. Find a principle searches every title and text.'
      },
      {
        title: 'Where a rule belongs',
        body: 'Choose General when the rule would hold if the project were written in another language. Choose a language when it depends on what that language offers, and a framework when it exists only because of that framework. Keep it as the project’s own when it names that project’s files, types or folders. General cannot be renamed, moved or deleted, and holds no frameworks.'
      },
      {
        title: 'Discussing a new principle',
        body: 'Press New principle in Library → Principles, or Discuss in a square of a map, and say the idea in your own words. Choose the project whose code the session may read: it needs a folder on this machine. The conversation opens beside the library. When the wording is right, press Save principle; what is saved appears in the library at once. You can hide the discussion and it keeps running. It cannot share its project with another session opened on the project alone. Write a principle opens the form instead, with no session.'
      },
      {
        title: 'Following what was saved',
        body: 'After a save, the discussion says whether its project receives the principle. If the project does not follow that place, Follow takes it whole, with every principle in it and any added later, and keeps the project’s other choices. When a principle was rewritten, the discussion names the projects that receive the new text.'
      },
      {
        title: 'What a project is built with',
        body: 'In a project’s Principles tab General and each language and framework is Not used, Chosen or Whole. Whole takes every principle, now and later, and you can leave some out. Chosen takes only the ones you tick, one at a time or a whole topic. New project asks which to take whole, and starts with General ticked once it holds a principle. The principles stay linked, so correcting one corrects it in every project that uses it.'
      },
      {
        title: 'The project’s own, and which wins',
        body: 'Write an own principle in a project’s Principles tab when a rule belongs to that project alone; you can move it into the library later. Sessions receive the general before the specific: General, the language, its frameworks, then the own principles, and where two disagree the more specific wins. Each holds up to 20,000 characters and is never cut.'
      },
      {
        title: 'Moving and organising',
        body: 'Move a principle from its form, its Move to… menu or by dragging it on the map. A move to another language or framework first shows who keeps it, starts receiving it or stops. Manage renames, moves and deletes languages and frameworks, and orders the topics.'
      },
      {
        title: 'Exporting to another Rekall',
        body: 'In a project’s Principles tab, press Export to see what the file will hold, then Download to save it. It holds the project’s own principles, the shared ones it follows, and whether General and each language or framework is taken whole or chosen. A principle left out goes too, marked as left out. No other project is named.'
      },
      {
        title: 'Importing from another Rekall',
        body: 'Create the project first, then press Import in its Principles tab and choose or drop the file. A preview shows what is new, the same or different, what will be created and how many principles the project will follow. Nothing is written until you press Import there. Where a principle differs, the text here stays unless you pick Take the file’s text; a shared one then changes in every project that uses it, and the preview names them.'
      },
      {
        title: 'What an import never does',
        body: 'An import only adds to what the project follows. It deletes no principle, and it writes everything or nothing. The two Rekalls stay separate: a later change in one reaches the other only when you export again and import the new file.'
      },
      {
        title: 'What a session may do',
        body: 'You write, organise and choose principles in the console. A session can also add or rewrite one when you ask it to, under General, a language, a framework or a project and an existing topic, creating a language or framework that is missing. It cannot delete a principle, create a topic or change which ones a project uses.'
      },
      {
        title: 'When to write a knowledge page instead',
        body: 'Write a principle for how code must be built: module layout, dependency direction, error handling, naming. Write a knowledge page for what the application does and how it runs, read on demand when the work touches it.'
      }
    ]
  },
  {
    id: 'markdown-references',
    group: 'around',
    label: 'Markdown references',
    summary: 'Link to resources in the current project. Use the arrow keys to move through suggestions, Enter or Tab to insert one, and Escape to close the list.',
    commandsHeading: '',
    commands: [],
    directTools: [],
    examples: [],
    references: [
      {
        label: 'Component',
        example: '[[Auth Service]]',
        description: 'Type [[ and choose a component by name.'
      },
      {
        label: 'Connection',
        example: '[[connection:gitlab]]',
        description: 'Type [[ and choose a connection by its project label.'
      },
      {
        label: 'Task',
        example: '[[task:RK-12]]',
        description: 'Type [[task: and search by task code or title. The link uses the task code.'
      },
      {
        label: 'Knowledge page',
        example: '[[page:Deployment]]',
        description: 'Type [[page: and search by title across all areas. In Read mode, select the reference to open the page.'
      }
    ]
  },
  {
    id: 'revisions',
    group: 'around',
    label: 'Revisions',
    summary: 'You revise a description in the console; a session answers it.',
    commandsHeading: 'Commands',
    commands: [
      { line: '/rk task:{task} revise', does: 'Auto applies a focused change in one session or adds follow-up steps and starts the first one.', calls: ['rekall_propose_step', 'rekall_step', 'rekall_feedback'] },
      { line: '/rk task:{task} rewrite fix', does: 'Corrects the wording of the description and stores it. Builds nothing.', calls: ['rekall_description'] },
      { line: '/rk task:{task} rewrite restructure', does: 'Lays the description out under the standard headings.', calls: ['rekall_description'] }
    ],
    directTools: [],
    examples: []
  },
  {
    id: 'diagrams',
    group: 'around',
    label: 'Diagrams',
    summary: 'A session reads the code and stores Mermaid sheets; the console draws them.',
    commandsHeading: 'Commands',
    commands: [
      { line: '/rk project:{project} generate kinds:sequence,state "how checkout decides what to charge"', does: 'One sheet per kind, linked to the code. With a task anchor it is stored on the task too.', calls: ['rekall_diagram'] },
      { line: '/rk project:{project} explain "how an order is placed"', does: 'A walkthrough the console plays one call at a time.', calls: ['rekall_diagram'] },
      { line: '/rk project:{project} ask diagram:<id> at:1#3 "why is the lock taken here?"', does: 'Answers a question about one walkthrough step; the answer shows under that step.', calls: ['rekall_context', 'rekall_walkthrough_answer'] }
    ],
    directTools: [],
    examples: []
  },
  {
    id: 'security',
    group: 'around',
    label: 'Security',
    summary: 'List what a project is built from, then decide which advisories really reach it.',
    commandsHeading: 'Commands',
    commands: [
      { line: '/rk project:{project} inventory', does: 'Records every library at its exact version; Rekall checks it against critical advisories.', calls: ['rekall_inventory'] },
      { line: '/rk project:{project} assess', does: 'Gives a verdict on each advisory not yet assessed.', calls: ['rekall_vulnerabilities', 'rekall_assess_vulnerability'] },
      { line: '/rk project:{project} assess advisory:GHSA-xxxx-xxxx-xxxx', does: 'Gives a verdict on one advisory.', calls: ['rekall_vulnerabilities', 'rekall_assess_vulnerability'] }
    ],
    directTools: [],
    examples: []
  },
  {
    id: 'outside',
    group: 'elsewhere',
    label: 'Outside Rekall',
    summary:
      'Registered once for every folder, the MCP server answers in any Claude Code session, including one Rekall did not open. Ask in plain words and the session picks the tool. Use labels and codes, never titles.',
    commandsHeading: 'Set up once',
    commands: [
      {
        line: 'claude mcp add --scope user --transport http rekall http://localhost:47355/mcp',
        does: 'Registers the server for every folder. Providers and models, in Settings, does the same in one click and repairs a registration.',
        calls: []
      }
    ],
    directTools: [],
    examples: [
      {
        title: 'Create a task in a project',
        prompt:
          'In Rekall, create a task in project {project} titled "Export the report as CSV". Describe what it is for, and add three steps: expose the endpoint, add the download button, cover it with tests.',
        tools: ['rekall_create_task']
      },
      {
        title: 'Create an epic and file a task under it',
        prompt: 'In Rekall, create an epic "Reporting" in project {project}, then file task {task} under it.',
        tools: ['rekall_create_task', 'rekall_join_epic']
      },
      {
        title: 'Add a step to a task',
        prompt: 'In Rekall, add a step "Cover the empty report" to task {task}.',
        tools: ['rekall_propose_step']
      },
      {
        title: 'Keep what this conversation settled',
        prompt: 'In Rekall, write a note on task {task} titled "Export formats" with what we settled on in this conversation.',
        tools: ['rekall_note']
      },
      {
        title: 'Log the commit you just made',
        prompt: 'In Rekall, log the commit I just made against task {task}.',
        tools: ['rekall_record_commit']
      },
      {
        title: 'Find where something was decided',
        prompt: 'Search Rekall for where we decided the CSV delimiter, then load the task it points to.',
        tools: ['rekall_search', 'rekall_context']
      }
    ]
  }
]

export const DEFAULT_HELP_CONTEXT: HelpContextId = 'load'

export function helpContextOf(segment: string | undefined): HelpContext {
  return HELP_CONTEXTS.find((context) => context.id === segment) ?? HELP_CONTEXTS[0]!
}
