use rekall_kernel::Instant;
use rekall_store::{company, project_section, section_context, task, ProjectStatus};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use super::*;
use crate::{
    knowledge::{KnowledgeProposal, KnowledgeStreamEvent},
    EventBus,
};

const ORIGINAL: &str = "Deploy. Check rollback.";
const DRAFT: &str = "Deploy to prod-eu. Check rollback.";
const REVISED: &str = "Check rollback. Deploy to prod-eu.";
const REASON: &str = "Check rollback before deploying.";

struct World {
    _database: rekall_store::Database,
    ctx: Ctx,
    project_id: Id,
    page_id: Id,
    discussion: KnowledgePageDiscussionService,
}

impl World {
    async fn new() -> Self {
        let database = rekall_store::open_temporary().await.unwrap();
        let db = &database.conn;
        let now = Instant::now();
        let company = company::Model {
            id: Id::random(),
            name: "Acme".into(),
            description: None,
            created_at: now,
            updated_at: now,
        };
        company.clone().into_active_model().insert(db).await.unwrap();
        let project_id = create_project(db, company.id, "vega", "VG").await;
        create_project(db, company.id, "orion", "OR").await;
        let mut source = task::Model::new("deploy".into(), "Deploy".into(), project_id, now);
        source.code = "VG-12".into();
        source.into_active_model().insert(db).await.unwrap();
        let area = section_context::Model {
            id: Id::random(),
            project_id,
            title: "Operations".into(),
            position: 0,
            created_at: now,
            updated_at: now,
        };
        let page = project_section::Model {
            id: Id::random(),
            project_id,
            context_id: area.id,
            title: "Deploy".into(),
            body_markdown: ORIGINAL.into(),
            position: 0,
            created_at: now,
            updated_at: now,
        };
        area.into_active_model().insert(db).await.unwrap();
        page.clone().into_active_model().insert(db).await.unwrap();
        let ctx = Ctx::new(db.clone(), EventBus::new());
        Self {
            discussion: KnowledgePageDiscussionService::new(ctx.clone()),
            ctx,
            project_id,
            page_id: page.id,
            _database: database,
        }
    }

    fn page(&self) -> PageDiscussionTarget {
        PageDiscussionTarget::Page { id: self.page_id }
    }

    async fn read(&self, target: PageDiscussionTarget) -> Result<PageDiscussionView> {
        self.discussion.read(&ProjectRef::bare("vega"), target).await
    }

    async fn submit(&self, target: PageDiscussionTarget, revision: &str, body: &str, reason: &str) -> Result<Id> {
        self.discussion
            .propose(&ProjectRef::bare("vega"), target, revision, body, reason)
            .await
    }

    async fn proposal(&self, action: KnowledgeAction, replace: bool, restructure: bool) -> Id {
        let title = if action == KnowledgeAction::Add {
            "Deploy to prod-eu"
        } else {
            "Deploy"
        };
        let proposed = KnowledgeProposalService::new(self.ctx.clone())
            .propose(
                None,
                Some("VG-12"),
                KnowledgeProposal {
                    changes: vec![ProposedChange {
                        edit: ProposedEdit::Page(PageEdit {
                            action,
                            title: Some(title.into()),
                            new_title: (action == KnowledgeAction::Rewrite).then(|| "Deploy to prod-eu".into()),
                            area: Some("Delivery".into()),
                            body: Some(DRAFT.into()),
                        }),
                        reason: Some("Describe the production deployment.".into()),
                        sources: vec![],
                    }],
                    replace,
                    restructure,
                    covered: vec![],
                },
            )
            .await
            .unwrap();
        proposed.recorded[0].change.id
    }

    async fn change(&self, id: Id) -> knowledge_change::Model {
        repo::knowledge_change::require(&self.ctx.db, id).await.unwrap()
    }

    async fn saved_page(&self) -> project_section::Model {
        repo::project_section::require(&self.ctx.db, self.page_id).await.unwrap()
    }

    async fn edit_saved_page(&self) {
        let page = self.saved_page().await;
        let edited = project_section::Model {
            body_markdown: "An edit from the console.".into(),
            ..page.clone()
        };
        repo::update_if_changed(&self.ctx.db, &page, edited, Instant::now()).await.unwrap();
    }
}

async fn create_project(db: &sea_orm::DatabaseConnection, company_id: Id, label: &str, task_key: &str) -> Id {
    let now = Instant::now();
    let project = project::Model {
        id: Id::random(),
        label: label.into(),
        title: label.into(),
        status: ProjectStatus::Active,
        icon: "folder".into(),
        description: None,
        blueprint_markdown: None,
        repo_folder: None,
        auto_commit: false,
        main_branch: None,
        pull_request_flow: false,
        knowledge_proposals: true,
        review_session_writes: false,
        auto_approve_steps: false, live_preview: false,
        task_key: task_key.into(),
        company_id,
        created_at: now,
        updated_at: now,
    };
    project.clone().into_active_model().insert(db).await.unwrap();
    project.id
}

#[tokio::test]
async fn knowledge_page_discussion_records_a_saved_page_rewrite_for_review() {
    let world = World::new().await;
    let saved = world.saved_page().await;
    let mut events = world.ctx.events.subscribe();
    let read = world.read(world.page()).await.unwrap();
    assert_eq!(
        (read.title.as_str(), read.area.as_str(), read.markdown.as_str()),
        ("Deploy", "Operations", ORIGINAL)
    );

    let id = world.submit(world.page(), &read.revision, REVISED, REASON).await.unwrap();

    let waiting = world.change(id).await;
    let before = PageSnapshot {
        title: "Deploy".into(),
        area: "Operations".into(),
        body: ORIGINAL.into(),
    };
    let after = PageSnapshot {
        body: REVISED.into(),
        ..before.clone()
    };
    assert_eq!(waiting.before_snapshot, Some(KnowledgeSnapshot::Page(before)));
    assert_eq!(waiting.after_snapshot, Some(KnowledgeSnapshot::Page(after)));
    assert_eq!(
        (waiting.action, waiting.state),
        (KnowledgeAction::Rewrite, KnowledgeChangeState::Pending)
    );
    assert_eq!(waiting.reason, REASON);
    assert_eq!(world.saved_page().await, saved);
    assert_eq!(
        events.try_recv().unwrap().downcast::<KnowledgeStreamEvent>().unwrap().project_id,
        world.project_id
    );
    assert!(events.try_recv().is_err());
}

#[tokio::test]
async fn knowledge_page_discussion_updates_a_waiting_add_or_rewrite_in_place() {
    for action in [KnowledgeAction::Add, KnowledgeAction::Rewrite] {
        let world = World::new().await;
        let id = world.proposal(action, false, false).await;
        let original = world.change(id).await;
        let saved = world.saved_page().await;
        let target = PageDiscussionTarget::Change { id };
        let read = world.read(target).await.unwrap();
        assert_eq!(
            (read.title.as_str(), read.area.as_str(), read.markdown.as_str()),
            ("Deploy to prod-eu", "Delivery", DRAFT)
        );

        let revised_id = world.submit(target, &read.revision, REVISED, REASON).await.unwrap();

        assert_eq!(revised_id, id);
        let revised = world.change(id).await;
        let after = PageSnapshot {
            title: read.title,
            area: read.area,
            body: REVISED.into(),
        };
        assert_eq!(
            revised,
            knowledge_change::Model {
                after_snapshot: Some(KnowledgeSnapshot::Page(after)),
                reason: REASON.into(),
                updated_at: revised.updated_at,
                ..original
            }
        );
        assert_eq!(world.saved_page().await, saved);
        let pages = repo::project_section::list_of_project(&world.ctx.db, world.project_id)
            .await
            .unwrap();
        assert_eq!(pages.len(), 1);
    }
}

#[tokio::test]
async fn knowledge_page_discussion_rejects_missing_or_foreign_targets() {
    let world = World::new().await;
    let id = world.proposal(KnowledgeAction::Add, false, false).await;
    for target in [world.page(), PageDiscussionTarget::Change { id }] {
        let foreign = world.discussion.read(&ProjectRef::bare("orion"), target).await.unwrap_err();
        assert!(matches!(foreign, RekallError::NotFound(_)));
        let foreign = world
            .discussion
            .propose(&ProjectRef::bare("orion"), target, &"a".repeat(64), REVISED, REASON)
            .await
            .unwrap_err();
        assert!(matches!(foreign, RekallError::NotFound(_)));
    }
    let missing = world.read(PageDiscussionTarget::Page { id: Id::random() }).await.unwrap_err();
    assert!(matches!(missing, RekallError::NotFound(_)));
}

#[tokio::test]
async fn knowledge_page_discussion_refuses_removals_restructures_and_invalid_text() {
    let world = World::new().await;
    let read = world.read(world.page()).await.unwrap();
    for (body, reason) in [
        (ORIGINAL, REASON),
        ("  ", REASON),
        (REVISED, " "),
        (&"b".repeat(100_001), REASON),
        (REVISED, &"r".repeat(1001)),
    ] {
        let error = world.submit(world.page(), &read.revision, body, reason).await.unwrap_err();
        assert!(error.is_illegal_argument(), "{error}");
    }
    for id in [
        world.proposal(KnowledgeAction::Remove, false, false).await,
        world.proposal(KnowledgeAction::Add, false, true).await,
    ] {
        let error = world.read(PageDiscussionTarget::Change { id }).await.unwrap_err();
        assert!(error.is_illegal_argument(), "{error}");
    }
}

#[tokio::test]
async fn knowledge_page_discussion_rejects_a_moved_live_baseline() {
    let world = World::new().await;
    let saved = world.read(world.page()).await.unwrap();
    let id = world.proposal(KnowledgeAction::Rewrite, false, false).await;
    let proposal = PageDiscussionTarget::Change { id };
    let waiting = world.read(proposal).await.unwrap();
    world.edit_saved_page().await;

    for (target, version) in [(world.page(), saved.revision), (proposal, waiting.revision)] {
        let error = world.submit(target, &version, REVISED, REASON).await.unwrap_err();
        assert!(matches!(error, RekallError::Conflict(_)), "{error}");
    }
    let error = world.read(proposal).await.unwrap_err();
    assert!(matches!(error, RekallError::Conflict(_)), "{error}");
}

#[tokio::test]
async fn knowledge_page_discussion_reports_the_competing_waiting_change() {
    let world = World::new().await;
    let saved = world.read(world.page()).await.unwrap();
    let id = world.proposal(KnowledgeAction::Rewrite, false, false).await;

    let error = world.submit(world.page(), &saved.revision, REVISED, REASON).await.unwrap_err();

    assert!(matches!(error, RekallError::Conflict(_)));
    assert!(error.message().contains(&id.to_string()), "{error}");
    assert_eq!(world.saved_page().await.body_markdown, ORIGINAL);
}

#[tokio::test]
async fn knowledge_page_discussion_refuses_tokens_for_a_different_or_superseded_target() {
    let world = World::new().await;
    let saved = world.read(world.page()).await.unwrap();
    let id = world.proposal(KnowledgeAction::Add, false, false).await;
    let target = PageDiscussionTarget::Change { id };
    let error = world.submit(target, &saved.revision, REVISED, REASON).await.unwrap_err();
    assert!(matches!(error, RekallError::Conflict(_)));

    let waiting = world.read(target).await.unwrap();
    world.submit(target, &waiting.revision, REVISED, REASON).await.unwrap();
    let error = world.submit(target, &waiting.revision, "A second edit.", REASON).await.unwrap_err();
    assert!(matches!(error, RekallError::Conflict(_)));

    let current = world.read(target).await.unwrap();
    let before = world.change(id).await;
    let settled = knowledge_change::Model {
        state: KnowledgeChangeState::Rejected,
        ..before.clone()
    };
    repo::update_if_changed(&world.ctx.db, &before, settled, Instant::now())
        .await
        .unwrap();
    let error = world.submit(target, &current.revision, "A second edit.", REASON).await.unwrap_err();
    assert!(matches!(error, RekallError::Conflict(_)));
}
