use rekall_kernel::RekallError;

use super::*;
use crate::EventBus;

async fn service() -> DeveloperProfileService {
    let database = rekall_store::open_in_memory().await.unwrap();
    DeveloperProfileService::new(Ctx::new(database.conn.clone(), EventBus::new()))
}

fn backend_architect() -> DeveloperProfileChange {
    DeveloperProfileChange {
        role: Some("  Backend architect  ".into()),
        familiar_with: Some("Java, Spring, SQL".into()),
        learning: Some("Vue 3 reactivity".into()),
        preferences: Some("   ".into()),
    }
}

#[tokio::test]
async fn a_profile_never_saved_reads_empty() {
    let profile = service().await.read().await.unwrap();

    assert!(profile.is_empty());
}

#[tokio::test]
async fn a_saved_profile_is_stripped_and_read_back() {
    let service = service().await;

    service.save(backend_architect()).await.unwrap();
    let profile = service.read().await.unwrap();

    assert_eq!(profile.role, "Backend architect");
    assert_eq!(profile.learning, "Vue 3 reactivity");
    assert_eq!(profile.preferences, "", "a blank field is kept empty");
    assert!(!profile.is_empty());
}

#[tokio::test]
async fn saving_again_replaces_the_one_profile() {
    let service = service().await;
    service.save(backend_architect()).await.unwrap();

    service.save(DeveloperProfileChange { role: Some("Frontend lead".into()), ..DeveloperProfileChange::default() }).await.unwrap();

    assert_eq!(service.read().await.unwrap(), DeveloperProfileView { role: "Frontend lead".into(), ..DeveloperProfileView::default() });
}

#[tokio::test]
async fn a_role_over_its_cap_is_refused_as_a_client_mistake() {
    let service = service().await;
    let change = DeveloperProfileChange { role: Some("r".repeat(ROLE_MAX_CHARACTERS + 1)), ..DeveloperProfileChange::default() };

    let refused = service.save(change).await.unwrap_err();

    assert!(matches!(refused, RekallError::IllegalArgument(_)));
    assert!(service.read().await.unwrap().is_empty());
}
