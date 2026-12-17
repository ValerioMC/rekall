use rekall_core::voice::{VoiceEffortOption, VoiceLanguage};

/// Preserves the original word sequence when refinement alters words beyond case and punctuation.
pub(crate) fn preserve_words_or_fallback(original: &str, refined: &str) -> (String, bool) {
    let original_trimmed = original.trim();
    let refined_trimmed = refined.trim();
    if refined_trimmed.is_empty() {
        return (original_trimmed.to_owned(), false);
    }
    if normalized_words(original_trimmed) == normalized_words(refined_trimmed) {
        (refined_trimmed.to_owned(), true)
    } else {
        (original_trimmed.to_owned(), false)
    }
}

/// Extracts lowercase alphanumeric word tokens, ignoring punctuation and whitespace.
fn normalized_words(text: &str) -> Vec<String> {
    let mut words = Vec::new();
    let mut current = String::new();
    for ch in text.chars() {
        if ch.is_alphanumeric() {
            for lower in ch.to_lowercase() {
                current.push(lower);
            }
        } else if !current.is_empty() {
            words.push(std::mem::take(&mut current));
        }
    }
    if !current.is_empty() {
        words.push(current);
    }
    words
}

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

pub(crate) fn refinement_prompt(text: &str, language: VoiceLanguage) -> String {
    let lang_rule = if language.is_explicit() {
        format!("The text is in {} ({}). Keep it strictly in that language and never translate.", language.label(), language.code())
    } else {
        "Keep the exact language of the text and never translate.".to_owned()
    };
    format!(
        "You are a punctuation and capitalization refiner for voice dictation.\n\
         Rules:\n\
         - Add or fix ONLY punctuation and capitalization.\n\
         - NEVER add, remove, replace, reorder, or translate any word.\n\
         - Keep technical terms (e.g. frontend, backend, effort, API, Rekall) exactly as written.\n\
         - {lang_rule}\n\
         - Output ONLY the refined text, with no explanation, quotes, or markdown.\n\n\
         Text:\n{text}"
    )
}
