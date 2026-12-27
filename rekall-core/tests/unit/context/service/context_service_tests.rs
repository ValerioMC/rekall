use rekall_kernel::Instant;
use rekall_store::{company, principle, project, step_link, step_visit, task, task_dependency, task_step, ProjectStatus, TaskKind, TaskStatus, TaskStepState};
use sea_orm::{ActiveModelTrait, DatabaseConnection, IntoActiveModel};

use super::*;
use crate::EventBus;

/// The field `name` of the context of `VG-12`, on a project with the given flags.
async fn project_field(name: &str, knowledge_proposals: bool, auto_approve_steps: bool, live_preview: bool) -> Option<String> {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let vega = a_project(db, |project| {
        project.knowledge_proposals = knowledge_proposals;
        project.auto_approve_steps = auto_approve_steps;
        project.live_preview = live_preview;
    })
    .await;
    let mut monitor = task::Model::new("monitor".into(), "Monitor payments".into(), vega.id, Instant::now());
    monitor.code = "VG-12".into();
    monitor.clone().into_active_model().insert(db).await.unwrap();
    let service = ContextService::new(Ctx::new(database.conn.clone(), EventBus::new()));

    let record = service.load(Some(AnchorEntity::Task), "VG-12", SessionPurpose::Everything).await.unwrap();

    record.references[0].fields.iter().find(|(field, _)| field == name).map(|(_, value)| value.clone())
}

#[tokio::test]
async fn a_project_that_proposes_knowledge_tells_the_session_to_before_its_last_wrapup() {
    let told = project_field("knowledge", true, false, false).await.expect("the project carries the field");

    assert!(told.starts_with("propose."), "{told}");
    assert!(told.contains("Before the wrapup that ends this session"), "{told}");
    assert!(told.contains("principles, behaviour and high-level design"), "{told}");
    assert!(told.contains("never source file names"), "{told}");
}

#[tokio::test]
async fn a_project_with_proposals_switched_off_carries_no_knowledge_field() {
    assert_eq!(project_field("knowledge", false, false, false).await, None);
}

#[tokio::test]
async fn a_project_that_approves_claims_tells_the_session_nobody_reviews_its_steps_or_tasks() {
    let told = project_field("auto-approve", true, true, false).await.expect("the project carries the field");

    assert!(told.starts_with("on."), "{told}");
    assert!(told.contains("a task with no steps"), "{told}");
    assert!(told.contains("approved at once"), "{told}");
}

#[tokio::test]
async fn a_project_that_leaves_claims_for_review_carries_no_auto_approve_field() {
    assert_eq!(project_field("auto-approve", true, false, false).await, None);
}

#[tokio::test]
async fn a_project_with_live_preview_explains_the_static_mockup_workflow() {
    let told = project_field("live-preview", true, false, true).await.expect("the project carries the field");

    assert!(told.starts_with("on."), "{told}");
    assert!(told.contains("rekall_preview"), "{told}");
    for instruction in [
        "starts with a mockup",
        "mockup step before the first step that changes a screen",
        "<mockup>",
        "prepare",
        "index.html",
        "HTML and CSS only",
        "example data",
        "radio buttons",
        "<details>",
        ":target",
        "shared folder",
        "publish",
        "Open mockup",
        "write no application code",
        "claim nothing",
        "state=\"approved\"",
        "never approve for the user",
        "never call the approval address",
    ] {
        assert!(told.contains(instruction), "{told}");
    }
}

#[tokio::test]
async fn a_project_without_live_preview_carries_no_live_preview_field() {
    assert_eq!(project_field("live-preview", true, false, false).await, None);
}

#[tokio::test]
async fn task_context_renders_waiting_and_approved_mockup_blocks() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let vega = a_project(db, |project| project.live_preview = true).await;
    let mut task = task::Model::new("monitor".into(), "Monitor payments".into(), vega.id, Instant::now());
    task.code = "VG-12".into();
    task.clone().into_active_model().insert(db).await.unwrap();

    let ctx = Ctx::new(database.conn.clone(), EventBus::new());
    let reviews = MockupReviewService::new(ctx.clone());
    let service = ContextService::new(ctx);
    let rev = Id::random();

    reviews.mark_waiting(task.id, rev).await.unwrap();
    let waiting_record = service.load(Some(AnchorEntity::Task), "VG-12", SessionPurpose::Everything).await.unwrap();
    let waiting_md = ContextRenderer.render(&DeveloperProfileView::default(), &[waiting_record]);
    assert!(waiting_md.contains(&format!("<mockup state=\"waiting\" revision=\"{rev}\">")), "{waiting_md}");
    assert!(waiting_md.contains("Publish or republish"), "{waiting_md}");
    assert!(waiting_md.contains("do not claim"), "{waiting_md}");

    reviews.mark_approved(task.id, rev, "/tmp/rekall/approved".into()).await.unwrap();
    let approved_record = service.load(Some(AnchorEntity::Task), "VG-12", SessionPurpose::Everything).await.unwrap();
    let approved_md = ContextRenderer.render(&DeveloperProfileView::default(), &[approved_record]);
    assert!(approved_md.contains(&format!("<mockup state=\"approved\" revision=\"{rev}\" approved-path=\"/tmp/rekall/approved\">")), "{approved_md}");
    assert!(approved_md.contains("/tmp/rekall/approved"), "{approved_md}");
}

#[tokio::test]
async fn a_tasks_context_carries_its_projects_principles_exactly_once() {
    let database = a_project_with_one_principle().await;
    let db = &database.conn;

    let records = [load_record(db, AnchorEntity::Task, "VG-1").await, load_record(db, AnchorEntity::Project, "vega").await];
    let rendered = ContextRenderer.render(&DeveloperProfileView::default(), &records);

    assert_eq!(rendered.matches("<principles count=\"1\">").count(), 1, "{rendered}");
    assert_eq!(rendered.matches("After its source.").count(), 1, "{rendered}");
}

#[tokio::test]
async fn a_session_that_writes_no_code_only_counts_the_principles_however_the_task_is_anchored() {
    let database = a_project_with_one_principle().await;
    let service = ContextService::new(Ctx::new(database.conn.clone(), EventBus::new()));
    let purpose = SessionPurpose::NoCode;

    let alone = [service.load(Some(AnchorEntity::Task), "VG-1", purpose).await.unwrap()];
    let beside_its_project = [
        service.load(Some(AnchorEntity::Project), "vega", purpose).await.unwrap(),
        service.load_task("vega", "VG-1", purpose).await.unwrap(),
    ];

    for records in [&alone[..], &beside_its_project[..]] {
        let rendered = ContextRenderer.render(&DeveloperProfileView::default(), records);
        assert_eq!(rendered.matches("<principles count=\"1\" loaded=\"false\">").count(), 1, "{rendered}");
        assert!(!rendered.contains("After its source."), "{rendered}");
    }
}

async fn a_project_with_one_principle() -> rekall_store::Database {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let vega = a_project(db, |_| {}).await;
    a_task(db, &vega, 1, |_| {}).await;
    let now = Instant::now();
    let topic_id = rekall_store::repository::principle_topic::last(db).await.unwrap().id;
    let own = principle::Model {
        id: Id::random(), set_id: None, project_id: Some(vega.id), topic_id, title: "How to name a channel".into(), body_markdown: "After its source.".into(),
        created_at: now, updated_at: now,
    };
    own.into_active_model().insert(db).await.unwrap();
    database
}

async fn a_project(db: &DatabaseConnection, configure: impl FnOnce(&mut project::Model)) -> project::Model {
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let mut vega = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: false, review_session_writes: false, auto_approve_steps: false, live_preview: false,
        task_key: "VG".into(), company_id: company.id, created_at: now, updated_at: now,
    };
    configure(&mut vega);
    vega.clone().into_active_model().insert(db).await.unwrap();
    vega
}

async fn a_task(db: &DatabaseConnection, project: &project::Model, number: i32, configure: impl FnOnce(&mut task::Model)) -> task::Model {
    let mut task = task::Model::new(format!("task-{number}"), format!("Task {number}"), project.id, Instant::now());
    task.number = number;
    task.code = format!("VG-{number}");
    configure(&mut task);
    task.clone().into_active_model().insert(db).await.unwrap();
    task
}

async fn a_step(db: &DatabaseConnection, task: &task::Model, position: i32, state: TaskStepState) -> task_step::Model {
    let mut step = task_step::Model::new(task.id, format!("Step {}", position + 1), position, Instant::now());
    step.mark_state(state);
    step.clone().into_active_model().insert(db).await.unwrap();
    step
}

async fn a_route(db: &DatabaseConnection, from: &task_step::Model, to: &task_step::Model) {
    step_link::Model::new(from.task_id, from.id, Some(to.id), "passed".into(), 0, Instant::now()).into_active_model().insert(db).await.unwrap();
}

async fn a_visit(db: &DatabaseConnection, step: &task_step::Model, ordinal: i32, left: bool) {
    let now = Instant::now();
    let mut visit = step_visit::Model::enter(step.task_id, step.id, ordinal, now);
    if left {
        visit.leave(Some("passed".into()), None, now);
    }
    visit.into_active_model().insert(db).await.unwrap();
}

async fn load_record(db: &DatabaseConnection, entity: AnchorEntity, value: &str) -> ContextRecord {
    ContextService::new(Ctx::new(db.clone(), EventBus::new())).load(Some(entity), value, SessionPurpose::Everything).await.unwrap()
}

fn assert_fields(record: &ContextRecord, expected: &[(&str, &str)]) {
    let fields: Vec<(&str, &str)> = record.fields.iter().map(|(name, value)| (name.as_str(), value.as_str())).collect();
    assert_eq!(fields, expected);
}

#[tokio::test]
async fn a_project_with_every_setting_on_lists_its_fields_in_order() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    a_project(db, |project| {
        project.auto_commit = true;
        project.auto_approve_steps = true;
        project.knowledge_proposals = true;
        project.live_preview = true;
    })
    .await;

    let record = load_record(db, AnchorEntity::Project, "vega").await;

    assert_fields(
        &record,
        &[
            ("status", "ACTIVE"),
            ("auto-commit", "on. Claiming a step with `rekall_step`, or writing the wrapup of a task with no steps, commits everything in the project's folder and logs that commit against the step or task. Do not `git commit` yourself."),
            ("auto-approve", "on. A step claimed with `rekall_step`, or a task with no steps claimed by its wrapup, is approved at once: nobody reviews it in the console. The task's status is not changed."),
            ("knowledge", "propose. Before the wrapup that ends this session (before the claim that closes it; on a flow, before the final wrapup), propose what the session adds to the project's knowledge base, and when it finishes the task, every lasting concept the task built: **At the end of a session** in the `/rk` file `enriching.md`. The wrapup then names those pages under `### In the knowledge base`. Proposals capture durable principles, behaviour and high-level design — never source file names, enum types or low-level code details."),
            ("live-preview", "on. Any work that changes what a person sees starts with a mockup, designed with the project's design skill where it names one. Plans place a mockup step before the first step that changes a screen, and screen steps build from the approved files in the `<mockup>` block. Call `rekall_preview` with the task anchor and action `prepare`, read the project's CSS and assets, write a standalone `index.html` with HTML and CSS only and example data in the draft, and copy any needed assets from the project or the shared folder into the draft. Scripts, `on*` handlers and `javascript:` URLs are refused on publish; show states with radio buttons, `<details>` or `:target`. Use relative asset paths and skip starting the project's runtime. Call `publish`, tell the user to click **Open mockup** on the task, write no application code, claim nothing, and wait. Apply each review comment to the draft and publish again to update the same browser tab. Claim only after the approval message arrives or when `<mockup state=\"approved\">` appears in context; never approve for the user and never call the approval address. Keep reusable assets in the shared folder for later drafts."),
        ],
    );
}

#[tokio::test]
async fn a_checklist_counts_its_steps_by_state_and_its_drafts_apart() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let project = a_project(db, |_| {}).await;
    let task = a_task(db, &project, 1, |_| {}).await;
    let states = [TaskStepState::Done, TaskStepState::Claimed, TaskStepState::Running, TaskStepState::Open, TaskStepState::Draft];
    for (position, state) in states.into_iter().enumerate() {
        a_step(db, &task, position as i32, state).await;
    }

    let record = load_record(db, AnchorEntity::Task, "VG-1").await;

    assert_fields(
        &record,
        &[("status", "TODO"), ("steps", "2 of 4 done, 2 open, 1 running, 1 awaiting review"), ("drafts", "1 not yet promoted to the checklist")],
    );
}

#[tokio::test]
async fn an_epic_counts_the_tasks_under_it() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let project = a_project(db, |_| {}).await;
    let epic = a_task(db, &project, 1, |task| task.kind = TaskKind::Epic).await;
    a_task(db, &project, 2, |task| task.epic_id = Some(epic.id)).await;

    let with_one = load_record(db, AnchorEntity::Task, "VG-1").await;
    a_task(db, &project, 3, |task| {
        task.epic_id = Some(epic.id);
        task.status = TaskStatus::Done;
    })
    .await;
    let with_two = load_record(db, AnchorEntity::Task, "VG-1").await;

    assert_fields(
        &with_one,
        &[("status", "TODO"), ("kind", "epic. It holds no steps: 1 task belongs to it (0 done), each inheriting its description and notes.")],
    );
    assert_fields(
        &with_two,
        &[("status", "TODO"), ("kind", "epic. It holds no steps: 2 tasks belong to it (1 done), each inheriting its description and notes.")],
    );
}

#[tokio::test]
async fn a_flow_says_where_the_work_stands() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let project = a_project(db, |_| {}).await;
    let task = a_task(db, &project, 1, |_| {}).await;
    let build = a_step(db, &task, 0, TaskStepState::Open).await;
    let check = a_step(db, &task, 1, TaskStepState::Open).await;
    a_route(db, &build, &check).await;

    let not_started = load_record(db, AnchorEntity::Task, "VG-1").await;
    a_visit(db, &build, 1, true).await;
    let between_steps = load_record(db, AnchorEntity::Task, "VG-1").await;
    a_visit(db, &check, 2, false).await;
    let on_a_step = load_record(db, AnchorEntity::Task, "VG-1").await;

    let flow_told = |told: &'static str| [("status", "TODO"), ("steps", "0 of 2 done, 2 open"), ("flow", told)];
    assert_fields(&not_started, &flow_told("the steps are routed and not started: the flow begins at step 1 \"Step 1\""));
    assert_fields(&between_steps, &flow_told("the steps are routed; no step is current after 1 moves"));
    assert_fields(
        &on_a_step,
        &flow_told("the steps are routed; the work stands on step 2 \"Step 2\" after 2 moves. Claim it with the `outcome` that happened"),
    );
}

#[tokio::test]
async fn a_task_waiting_for_another_names_it_and_where_it_stands() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let project = a_project(db, |_| {}).await;
    let waiting = a_task(db, &project, 1, |_| {}).await;
    let awaited = a_task(db, &project, 2, |_| {}).await;
    task_dependency::Model::new(waiting.id, awaited.id, Instant::now()).into_active_model().insert(db).await.unwrap();

    let record = load_record(db, AnchorEntity::Task, "VG-1").await;

    assert_fields(
        &record,
        &[("status", "TODO"), ("depends-on", "`task:VG-2` (not accepted). The run queue starts this task only once all are accepted.")],
    );
}
