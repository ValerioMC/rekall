//! A set's name, its description and a principle's title as they are stored, and when a title is
//! already in use.

use rekall_kernel::{jstr, Id};
use rekall_store::principle;
use rekall_store::repository::equals_ignore_case;

pub fn kept(written: Option<&str>) -> String {
    jstr::strip(written.unwrap_or_default()).to_string()
}

/// A blank description is no description.
pub fn kept_description(written: Option<&str>) -> Option<String> {
    Some(kept(written)).filter(|description| !description.is_empty())
}

/// The principle of the same owner already titled `title`, ignoring case, other than `except`.
pub fn clashing<'a>(owned: &'a [principle::Model], title: &str, except: Option<Id>) -> Option<&'a principle::Model> {
    owned.iter().find(|held| Some(held.id) != except && equals_ignore_case(&held.title, title))
}
