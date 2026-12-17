use super::*;

#[test]
fn installing_the_skill_packages_the_shared_workflow_without_claude_paths() {
    let home = tempfile::tempdir().unwrap();
    let skill = RekallSkill::under(home.path());
    assert!(!skill.installed());
    skill.install().unwrap();
    assert!(skill.installed());
    let body = fs::read_to_string(home.path().join("skills/rekall/SKILL.md")).unwrap();
    assert!(body.starts_with("---\nname: rekall\n"));
    assert!(body.contains("references/"));
    assert!(!body.contains(".claude/"));
    assert!(!body.contains("$ARGUMENTS"));
    assert!(!body.contains("Skill tool"));
    assert!(body.contains("| `plan` | `planning.md` |"));
    assert!(body.contains("### Mockup approval"));
    assert!(body.contains("write no application code, claim nothing and wait"));
    assert!(body.contains("Never approve for the user and never call the approval address"));
    let planning = fs::read_to_string(home.path().join("skills/rekall/references/planning.md")).unwrap();
    assert_eq!(planning, include_str!("../../../../.claude/rk/planning.md"));
    assert!(planning.contains("### Mockup approval"));
    assert!(home.path().join("skills/rekall/references/replanning.md").is_file());
    assert!(fs::read_to_string(home.path().join("skills/rekall/references/stepping.md")).unwrap().contains("**Mockup approval**"));
    assert!(fs::read_to_string(home.path().join("skills/rekall/references/revising.md")).unwrap().contains("**Mockup approval**"));
}
