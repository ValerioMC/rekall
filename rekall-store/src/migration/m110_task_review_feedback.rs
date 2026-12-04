use super::{changeset, exec};

changeset!(TaskReviewFeedback, "110-task-review-feedback", |manager| {
    exec(manager, &["ALTER TABLE task ADD COLUMN review_feedback TEXT"]).await
});
