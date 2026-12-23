//! A set's name and a principle's title as they are stored, and when they are already in use.

use rekall_kernel::{jstr, Id};
use rekall_store::principle;
use rekall_store::repository::equals_ignore_case;

pub(crate) fn kept(written: Option<&str>) -> String {
    jstr::strip(written.unwrap_or_default()).to_string()
}

/// The principle of the same owner already titled `title`, ignoring case, other than `except`.
pub(crate) fn clashing<'a>(owned: &'a [principle::Model], title: &str, except: Option<Id>) -> Option<&'a principle::Model> {
    owned.iter().find(|held| Some(held.id) != except && equals_ignore_case(&held.title, title))
}
