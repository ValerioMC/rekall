//! What every writer of a "Where to find it" entry holds to, so a session and the console refuse the
//! same things.

use rekall_kernel::{jstr, Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::section_coordinate::{
    self, ADDRESS_MAX_CHARACTERS, ENVIRONMENT_MAX_CHARACTERS, NAME_MAX_CHARACTERS, NOTE_MAX_CHARACTERS,
};
use sea_orm::ConnectionTrait;

use crate::text_rule;

const CREDENTIAL_PARAMETERS: [&str; 6] = ["token", "access_token", "password", "secret", "api_key", "apikey"];

/// The name as stored: trimmed, present, and within the column.
pub fn name(name: Option<&str>) -> Result<String> {
    let name = text_rule::present(name).ok_or_else(|| RekallError::illegal("An entry needs a name."))?;
    within("name", name, NAME_MAX_CHARACTERS)
}

/// The URL, command or path as stored: trimmed, present, within the column and free of credentials.
pub fn address(address: Option<&str>) -> Result<String> {
    let address = text_rule::present(address).ok_or_else(|| RekallError::illegal("An entry needs an address: a URL, a command or a path."))?;
    if holds_credential(address) {
        return Err(RekallError::illegal(
            "This address holds a credential, which an entry never keeps. Remove it, and keep the credential in Connections.",
        ));
    }
    within("address", address, ADDRESS_MAX_CHARACTERS)
}

/// The environment as stored, empty when the entry belongs to none.
pub fn environment(environment: Option<&str>) -> Result<String> {
    within("environment", text_rule::present(environment).unwrap_or_default(), ENVIRONMENT_MAX_CHARACTERS)
}

/// The note as stored, empty when there is none.
pub fn note(note: Option<&str>) -> Result<String> {
    within("note", text_rule::present(note).unwrap_or_default(), NOTE_MAX_CHARACTERS)
}

/// The binding an entry is reached through, which has to be one of its project's.
pub async fn connection(db: &impl ConnectionTrait, project_id: Id, binding_id: Option<Id>) -> Result<Option<Id>> {
    let Some(binding_id) = binding_id else {
        return Ok(None);
    };
    match repo::project_connection::find(db, project_id, binding_id).await? {
        Some(binding) => Ok(Some(binding.id)),
        None => Err(RekallError::illegal("That connection is not one this project binds.")),
    }
}

/// The entry of `project_id` already holding this name in this environment (ignoring case), other
/// than `except`.
pub async fn clashing(
    db: &impl ConnectionTrait,
    project_id: Id,
    name: &str,
    environment: &str,
    except: Option<Id>,
) -> Result<Option<section_coordinate::Model>> {
    let entries = repo::section_coordinate::list_of_project(db, project_id).await?;
    Ok(entries.into_iter().find(|entry| {
        Some(entry.id) != except
            && jstr::equals_ignore_case(&entry.name, name)
            && jstr::equals_ignore_case(&entry.environment, environment)
    }))
}

/// How an entry is called in a refusal: its name, and its environment when it has one.
pub fn called(entry: &section_coordinate::Model) -> String {
    if entry.environment.is_empty() {
        return format!("'{}'", entry.name);
    }
    format!("'{}' for {}", entry.name, entry.environment)
}

/// The place an entry takes at the end of `section_id`.
pub async fn next_position(db: &impl ConnectionTrait, section_id: Id) -> Result<i32> {
    let held = repo::section_coordinate::list_of_section(db, section_id).await?;
    Ok(held.iter().map(|entry| entry.position + 1).max().unwrap_or(0))
}

fn within(property: &str, value: &str, max: usize) -> Result<String> {
    text_rule::within(value, max, |length| format!("An entry's {property} is capped at {max} characters and this one is {length}."))
}

/// A URL with a user or password, or with a query parameter that carries a secret, anywhere in the
/// text, so a command that holds such a URL is refused too.
fn holds_credential(address: &str) -> bool {
    address.split_whitespace().any(|word| carries_user_info(word) || carries_secret_parameter(word))
}

fn carries_user_info(word: &str) -> bool {
    word.split("://").skip(1).any(|after_scheme| after_scheme.split(['/', '?', '#']).next().is_some_and(|authority| authority.contains('@')))
}

fn carries_secret_parameter(word: &str) -> bool {
    word.split_once('?').is_some_and(|(_, query)| {
        query
            .split(['&', '?', '#'])
            .filter_map(|pair| pair.split('=').next())
            .any(|parameter| CREDENTIAL_PARAMETERS.iter().any(|secret| parameter.eq_ignore_ascii_case(secret)))
    })
}

#[cfg(test)]
#[path = "../../../tests/unit/section/rule/coordinate_rules_tests.rs"]
mod tests;
