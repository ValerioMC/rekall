use rekall_core::token::{TokenCount, UnitUsage, WorkUnit};
use rekall_kernel::Instant;
use serde::Deserialize;
use serde_json::Value;

use super::work_terms::{unit_of_anchors, unit_of_prompt};

#[derive(Default)]
pub(super) struct AntigravityTranscriptLedger {
    current: Option<WorkUnit>,
    spent: Vec<UnitUsage>,
}

#[derive(Deserialize)]
struct TranscriptStep {
    #[serde(rename = "type", default)]
    kind: String,
    #[serde(default)]
    created_at: Option<Instant>,
    #[serde(default)]
    content: Option<String>,
    #[serde(default)]
    input_tokens: u64,
    #[serde(default)]
    cache_read_tokens: u64,
    #[serde(default)]
    output_tokens: u64,
    #[serde(default)]
    tool_calls: Vec<ToolCall>,
}

#[derive(Deserialize)]
struct ToolCall {
    #[serde(default)]
    name: String,
    #[serde(default)]
    args: Value,
}

impl AntigravityTranscriptLedger {
    pub(super) fn read_line(&mut self, line: &str) {
        let Ok(step) = serde_json::from_str::<TranscriptStep>(line) else {
            return;
        };
        if step.kind == "USER_INPUT" {
            if let Some(text) = step.content.as_deref() {
                if let Some(unit) = unit_of_user_input(text) {
                    self.current = Some(self.continued(unit));
                }
            }
            return;
        }
        if step.kind == "PLANNER_RESPONSE" {
            self.charge(&step);
            for call in &step.tool_calls {
                if let Some(unit) = self.unit_from_tool_call(call) {
                    self.current = Some(unit);
                }
            }
        }
    }

    pub(super) fn spent(self) -> Vec<UnitUsage> {
        self.spent
    }

    fn charge(&mut self, step: &TranscriptStep) {
        let tokens = TokenCount {
            input: step.input_tokens.saturating_sub(step.cache_read_tokens),
            cache_creation: 0,
            cache_read: step.cache_read_tokens,
            output: step.output_tokens,
        };
        if tokens.is_empty() {
            return;
        }
        let Some(unit) = &self.current else { return };
        let day = step.created_at.map(|time| time.start_of_day());
        if let Some(existing) = self.spent.iter_mut().find(|usage| usage.unit == *unit && usage.at == day) {
            existing.tokens += tokens;
        } else {
            self.spent.push(UnitUsage { unit: unit.clone(), at: day, tokens });
        }
    }

    fn unit_from_tool_call(&self, call: &ToolCall) -> Option<WorkUnit> {
        let name = call.name.rsplit("__").next().unwrap_or(&call.name);
        if !matches!(name, "rekall_context" | "rekall_step") {
            return None;
        }
        let anchors = arg_string(&call.args, "anchors")?;
        let unit = unit_of_anchors(&anchors)?;
        match name {
            "rekall_context" => Some(self.continued(unit)),
            _ => match arg_string(&call.args, "state")?.trim().to_ascii_lowercase().as_str() {
                "running" | "start" => Some(unit.on_step(arg_string(&call.args, "step").as_deref())),
                "claimed" | "done" | "open" => Some(unit),
                _ => None,
            },
        }
    }

    fn continued(&self, unit: WorkUnit) -> WorkUnit {
        match &self.current {
            Some(current) if unit.step.is_none() && current.same_task(&unit) => current.clone(),
            _ => unit,
        }
    }
}

fn unit_of_user_input(content: &str) -> Option<WorkUnit> {
    let body = content
        .split("<USER_REQUEST>")
        .nth(1)
        .and_then(|rest| rest.split("</USER_REQUEST>").next())
        .unwrap_or(content);
    unit_of_prompt(body)
}

fn arg_string(args: &Value, key: &str) -> Option<String> {
    let value = args.get(key)?;
    match value {
        Value::String(text) => {
            if let Ok(unquoted) = serde_json::from_str::<String>(text) {
                Some(unquoted)
            } else {
                Some(text.clone())
            }
        }
        Value::Number(num) => Some(num.to_string()),
        _ => None,
    }
}
