use super::*;

#[test]
fn a_header_reads_both_ranges_and_a_missing_count_is_one() {
    assert_eq!(HunkHeader::parse("@@ -12,3 +14,5 @@ fn broker()"), Some(HunkHeader { old_start: 12, old_count: 3, new_start: 14, new_count: 5 }));
    assert_eq!(HunkHeader::parse("@@ -7 +7 @@"), Some(HunkHeader { old_start: 7, old_count: 1, new_start: 7, new_count: 1 }));
    assert_eq!(HunkHeader::parse("+@@ -1 +1 @@"), None);
}

#[test]
fn a_pure_insertion_has_no_old_end_and_moves_lines_below_it_down() {
    let inserted = HunkHeader::parse("@@ -0,0 +1,20 @@").unwrap();
    assert_eq!((inserted.old_end(), inserted.line_delta()), (None, 20));
    let replaced = HunkHeader::parse("@@ -10,4 +10,1 @@").unwrap();
    assert_eq!((replaced.old_end(), replaced.line_delta()), (Some(13), -3));
}

#[test]
fn hunks_are_grouped_by_the_file_they_change_including_a_deleted_one() {
    let diff = "diff --git a/src/broker.rs b/src/broker.rs\n\
                --- a/src/broker.rs\n\
                +++ b/src/broker.rs\n\
                @@ -0,0 +1,20 @@\n\
                +use std::fmt;\n\
                @@ -40,2 +60,3 @@ fn session()\n\
                -old\n\
                diff --git a/src/helper.rs b/src/helper.rs\n\
                --- a/src/helper.rs\n\
                +++ /dev/null\n\
                @@ -1,30 +0,0 @@\n";
    let by_file = HunkHeader::parse_by_file(diff);
    assert_eq!(by_file["src/broker.rs"].len(), 2);
    assert_eq!(by_file["src/broker.rs"][1].new_start, 60);
    assert_eq!(by_file["src/helper.rs"], vec![HunkHeader { old_start: 1, old_count: 30, new_start: 0, new_count: 0 }]);
}
