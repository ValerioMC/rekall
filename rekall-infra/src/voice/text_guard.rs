use rekall_core::voice::VoiceEffortOption;

/// Returns the last `max_words` whitespace-separated words as continuity context for the next chunk.
pub(crate) fn continuity_tail(accumulated: &str, max_words: usize) -> String {
    let words: Vec<&str> = accumulated.split_whitespace().collect();
    if words.len() <= max_words {
        words.join(" ")
    } else {
        words[words.len() - max_words..].join(" ")
    }
}

pub(crate) fn append_transcript(accumulated: &mut String, chunk_text: &str) {
    let trimmed = chunk_text.trim();
    if trimmed.is_empty() {
        return;
    }
    if !accumulated.is_empty() {
        accumulated.push(' ');
    }
    accumulated.push_str(trimmed);
}

/// Picks `Low` when offered by the model, otherwise the first available effort level.
pub(crate) fn default_effort_for(efforts: &[VoiceEffortOption]) -> Option<String> {
    efforts
        .iter()
        .find(|effort| effort.id.eq_ignore_ascii_case("low"))
        .or_else(|| efforts.first())
        .map(|effort| effort.id.clone())
}

pub(crate) fn effort_label(id: &str) -> String {
    match id.to_ascii_lowercase().as_str() {
        "none" => "None".into(),
        "low" => "Low".into(),
        "medium" => "Medium".into(),
        "high" => "High".into(),
        "xhigh" => "Extra high".into(),
        "max" => "Max".into(),
        other => {
            let mut chars = other.chars();
            match chars.next() {
                Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
                None => String::new(),
            }
        }
    }
}
