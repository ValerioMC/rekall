use super::*;

#[test]
fn a_bare_message_number_points_at_sheet_zero() {
    assert_eq!(StepReference::parse("#18"), Ok(StepReference { sheet: 0, message: 18 }));
}

#[test]
fn a_sheet_before_the_hash_points_at_that_sheet() {
    assert_eq!(StepReference::parse("2#3"), Ok(StepReference { sheet: 2, message: 3 }));
}

#[test]
fn messages_are_numbered_from_one() {
    assert!(StepReference::parse("#0").unwrap_err().contains("numbered from 1"));
}

#[test]
fn anything_else_is_refused_with_the_expected_form() {
    for reference in ["18", "#", "#x", "#+3", "-1#2", "s#2", "1#2#3", " #2", ""] {
        let reason = StepReference::parse(reference).unwrap_err();
        assert!(reason.contains("`#n`") && reason.contains("`s#n`"), "{reference}: {reason}");
    }
}
