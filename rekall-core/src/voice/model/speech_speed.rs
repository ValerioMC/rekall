use serde::Deserialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
pub enum SpeechSpeed {
    #[serde(rename = "0.8")]
    Slower,
    #[serde(rename = "1")]
    Normal,
    #[serde(rename = "1.2")]
    Faster,
    #[serde(rename = "1.5")]
    Fastest,
}
