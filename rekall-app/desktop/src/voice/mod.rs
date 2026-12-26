pub mod speech_controller;
pub mod voice_controller;
mod voice_script;

pub use speech_controller::{manage as manage_speech, silence_page};
pub use voice_controller::{cancel, manage};
pub use voice_script::voice_script;
