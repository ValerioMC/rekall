use std::fmt;

use rekall_kernel::{RekallError, Result};
use serde::{Deserialize, Serialize};

/// Language hint for live dictation. `Auto` detects on the first confident chunk and locks it.
#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum VoiceLanguage {
    #[default]
    Auto,
    It,
    En,
    Es,
    Fr,
    De,
    Pt,
}

impl VoiceLanguage {
    pub const ALL: [Self; 7] = [Self::Auto, Self::It, Self::En, Self::Es, Self::Fr, Self::De, Self::Pt];

    pub fn code(self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::It => "it",
            Self::En => "en",
            Self::Es => "es",
            Self::Fr => "fr",
            Self::De => "de",
            Self::Pt => "pt",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Auto => "Auto",
            Self::It => "Italiano",
            Self::En => "English",
            Self::Es => "Español",
            Self::Fr => "Français",
            Self::De => "Deutsch",
            Self::Pt => "Português",
        }
    }

    pub fn parse(raw: &str) -> Result<Self> {
        let normalized = raw.trim().to_ascii_lowercase();
        let primary = normalized.split(['-', '_']).next().unwrap_or("");
        match primary {
            "auto" => Ok(Self::Auto),
            "it" | "italian" | "italiano" => Ok(Self::It),
            "en" | "english" => Ok(Self::En),
            "es" | "spanish" | "español" | "espanol" => Ok(Self::Es),
            "fr" | "french" | "français" | "francais" => Ok(Self::Fr),
            "de" | "german" | "deutsch" => Ok(Self::De),
            "pt" | "portuguese" | "português" | "portugues" => Ok(Self::Pt),
            _ => Err(RekallError::illegal(format!("Unsupported voice language: '{raw}'."))),
        }
    }

    /// Parses a detected language code from an ASR engine, returning `None` for unknown codes or `auto`.
    pub fn from_detected(raw: &str) -> Option<Self> {
        Self::parse(raw).ok().filter(|lang| *lang != Self::Auto)
    }

    pub fn is_explicit(self) -> bool {
        self != Self::Auto
    }
}

impl fmt::Display for VoiceLanguage {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.code())
    }
}
