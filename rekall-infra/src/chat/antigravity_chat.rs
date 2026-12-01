use std::collections::{HashSet, VecDeque};
use std::io;
use std::path::Path;
use std::time::Instant;

use rekall_core::chat::{ChatBody, ContextFill, NoticeKind, ToolInput, TurnOutcome, TurnUsage};
use rekall_kernel::{Id, RekallError, Result};
use serde::Deserialize;
use serde_json::{json, Value};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader, Lines};
use tokio::process::{Child, ChildStdin, ChildStdout, Command};
use tokio::sync::mpsc;
use tracing::{debug, warn};

use crate::antigravity::acp_client::AcpClient;
use crate::session::SessionOptions;

pub(super) enum AntigravityInput {
    Message(String),
    Interrupt,
    Approval { request_id: String, allow: bool },
}

pub(super) struct AntigravityChat {
    session_id: String,
    started: ChatBody,
    input: ChildStdin,
    lines: Lines<BufReader<ChildStdout>>,
    next_id: u32,
    next_approval: u64,
    next_message: u64,
    turn: Option<ActiveTurn>,
    queued: VecDeque<String>,
    approvals: VecDeque<PendingApproval>,
    completed_tools: HashSet<String>,
    context: Option<ContextFill>,
}

struct ActiveTurn {
    request_id: u32,
    started_at: Instant,
    interrupted: bool,
    text_id: Option<String>,
    text_buf: String,
    thinking_id: Option<String>,
    thinking_buf: String,
}

struct PendingApproval {
    rpc_id: Value,
    view_id: String,
    allow_option: String,
    deny_option: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SessionNewReply {
    session_id: String,
    #[serde(default)]
    models: Option<SessionModels>,
    #[serde(default)]
    modes: Option<SessionModes>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SessionModels {
    #[serde(default)]
    current_model_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SessionModes {
    #[serde(default)]
    current_mode_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PromptReply {
    #[serde(default)]
    stop_reason: Option<String>,
    #[serde(default)]
    usage: Option<AcpUsage>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AcpUsage {
    #[serde(default)]
    input_tokens: u64,
    #[serde(default)]
    output_tokens: u64,
    #[serde(default)]
    cached_read_tokens: u64,
    #[serde(default)]
    cached_write_tokens: u64,
}

impl AntigravityChat {
    pub(super) async fn open(command: Command, options: &SessionOptions, directory: &Path) -> Result<(Child, Self)> {
        let directory = std::path::absolute(directory)
            .map_err(|failure| RekallError::conflict(format!("Could not resolve the Chat folder: {failure}")))?;
        let cwd = directory.to_string_lossy().into_owned();
        let (mut client, version) = AcpClient::start(command).await?;
        let opened: SessionNewReply = client
            .request(
                "session/new",
                json!({
                    "cwd": cwd,
                    "mcpServers": [],
                }),
            )
            .await?;
        let mut model = opened.models.map(|m| m.current_model_id).unwrap_or_default();
        if let Some(chosen) = options.model.as_deref() {
            let _: Value = client
                .request(
                    "session/set_model",
                    json!({
                        "sessionId": opened.session_id,
                        "modelId": chosen,
                    }),
                )
                .await?;
            model = chosen.to_owned();
        }
        let permission_mode = if options.skip_permissions {
            "bypassPermissions".to_owned()
        } else {
            opened.modes.map(|m| m.current_mode_id).filter(|m| !m.is_empty()).unwrap_or_else(|| "default".to_owned())
        };
        let (child, input, output, next_id) = client.into_parts();
        let chat = Self {
            session_id: opened.session_id,
            started: ChatBody::SessionStarted { model, cwd, permission_mode, version },
            input,
            lines: output.lines(),
            next_id,
            next_approval: 0,
            next_message: 0,
            turn: None,
            queued: VecDeque::new(),
            approvals: VecDeque::new(),
            completed_tools: HashSet::new(),
            context: None,
        };
        Ok((child, chat))
    }

    pub(super) async fn run(
        mut self,
        id: Id,
        first: String,
        mut commands: mpsc::UnboundedReceiver<AntigravityInput>,
        events: mpsc::Sender<ChatBody>,
    ) {
        if let Err(failure) = self.follow(first, &mut commands, &events).await {
            warn!(chat_id = %id, %failure, "Antigravity Chat stream closed");
            let _ = events
                .send(ChatBody::notice(
                    NoticeKind::Warning,
                    format!("Antigravity Chat lost its connection. {failure}"),
                ))
                .await;
        }
    }

    async fn follow(
        &mut self,
        first: String,
        commands: &mut mpsc::UnboundedReceiver<AntigravityInput>,
        events: &mpsc::Sender<ChatBody>,
    ) -> io::Result<()> {
        emit(events, self.started.clone()).await?;
        self.start_turn(&first).await?;
        loop {
            let bodies = tokio::select! {
                line = self.lines.next_line() => {
                    let Some(line) = line? else { return Ok(()) };
                    self.receive(&line).await?
                }
                command = commands.recv() => {
                    let Some(command) = command else { return Ok(()) };
                    self.accept(command).await?
                }
            };
            for body in bodies {
                emit(events, body).await?;
            }
            self.start_next(events).await?;
        }
    }

    async fn accept(&mut self, command: AntigravityInput) -> io::Result<Vec<ChatBody>> {
        match command {
            AntigravityInput::Message(text) => self.queued.push_back(text),
            AntigravityInput::Interrupt => self.interrupt().await?,
            AntigravityInput::Approval { request_id, allow } => return self.answer(&request_id, allow).await,
        }
        Ok(Vec::new())
    }

    async fn start_turn(&mut self, text: &str) -> io::Result<()> {
        self.next_id += 1;
        let request_id = self.next_id;
        self.send(json!({
            "jsonrpc": "2.0",
            "id": request_id,
            "method": "session/prompt",
            "params": {
                "sessionId": self.session_id,
                "prompt": [{ "type": "text", "text": text }],
            }
        }))
        .await?;
        self.turn = Some(ActiveTurn {
            request_id,
            started_at: Instant::now(),
            interrupted: false,
            text_id: None,
            text_buf: String::new(),
            thinking_id: None,
            thinking_buf: String::new(),
        });
        Ok(())
    }

    async fn start_next(&mut self, events: &mpsc::Sender<ChatBody>) -> io::Result<()> {
        if self.turn.is_none() {
            if let Some(text) = self.queued.pop_front() {
                emit(events, ChatBody::UserMessage { text: text.clone() }).await?;
                self.start_turn(&text).await?;
            }
        }
        Ok(())
    }

    async fn interrupt(&mut self) -> io::Result<()> {
        let Some(turn) = &mut self.turn else { return Ok(()) };
        turn.interrupted = true;
        self.send(json!({
            "jsonrpc": "2.0",
            "method": "session/cancel",
            "params": { "sessionId": self.session_id },
        }))
        .await
    }

    async fn answer(&mut self, request_id: &str, allow: bool) -> io::Result<Vec<ChatBody>> {
        let Some(position) = self.approvals.iter().position(|pending| pending.view_id == request_id) else {
            return Ok(Vec::new());
        };
        let pending = self.approvals.remove(position).expect("position was just located");
        let option_id = if allow { pending.allow_option } else { pending.deny_option };
        self.send(json!({
            "jsonrpc": "2.0",
            "id": pending.rpc_id,
            "result": {
                "outcome": {
                    "outcome": "selected",
                    "optionId": option_id,
                }
            }
        }))
        .await?;
        Ok(vec![ChatBody::PermissionResolved { request_id: pending.view_id, allowed: allow }])
    }

    async fn receive(&mut self, line: &str) -> io::Result<Vec<ChatBody>> {
        let Ok(message) = serde_json::from_str::<Value>(line) else {
            debug!("Ignoring non-JSON Antigravity ACP line");
            return Ok(Vec::new());
        };
        if let Some(method) = message.get("method").and_then(Value::as_str) {
            let params = message.get("params").cloned().unwrap_or(Value::Null);
            if let Some(rpc_id) = message.get("id").cloned() {
                return Ok(self.server_request(method, rpc_id, params));
            }
            return Ok(self.notification(method, params));
        }
        if let Some(id) = message.get("id").and_then(Value::as_u64) {
            return Ok(self.reply(id as u32, message.get("result"), message.get("error")));
        }
        Ok(Vec::new())
    }

    fn server_request(&mut self, method: &str, rpc_id: Value, params: Value) -> Vec<ChatBody> {
        if method != "session/request_permission" {
            return Vec::new();
        }
        self.next_approval += 1;
        let view_id = format!("agy-perm-{}", self.next_approval);
        let tool_call = params.get("toolCall").unwrap_or(&Value::Null);
        let tool_use_id = tool_call
            .get("toolCallId")
            .and_then(Value::as_str)
            .map(String::from)
            .unwrap_or_else(|| view_id.clone());
        let (name, input) = tool_call_input(tool_call);
        let (allow_option, deny_option) = permission_options(params.get("options"));
        self.approvals.push_back(PendingApproval {
            rpc_id,
            view_id: view_id.clone(),
            allow_option,
            deny_option,
        });
        vec![ChatBody::PermissionRequested { request_id: view_id, tool_use_id, name, input }]
    }

    fn notification(&mut self, method: &str, params: Value) -> Vec<ChatBody> {
        if method != "session/update" {
            return Vec::new();
        }
        let Some(update) = params.get("update") else { return Vec::new() };
        let Some(kind) = update.get("sessionUpdate").and_then(Value::as_str) else { return Vec::new() };
        match kind {
            "agent_message_chunk" => self.on_text_chunk(update),
            "agent_thought_chunk" => self.on_thought_chunk(update),
            "tool_call" => self.on_tool_call(update),
            "tool_call_update" => self.on_tool_call_update(update),
            "usage_update" => {
                if let (Some(used), Some(size)) = (
                    update.get("used").and_then(Value::as_u64),
                    update.get("size").and_then(Value::as_u64),
                ) {
                    if used > 0 && size > 0 {
                        self.context = Some(ContextFill { used_tokens: used, window_tokens: size });
                    }
                }
                Vec::new()
            }
            _ => Vec::new(),
        }
    }

    fn on_text_chunk(&mut self, update: &Value) -> Vec<ChatBody> {
        let Some(chunk) = extract_content_text(update.get("content")) else { return Vec::new() };
        if chunk.is_empty() {
            return Vec::new();
        }
        let mut out = self.flush_thinking();
        let id = self.ensure_text_id();
        if let Some(turn) = &mut self.turn {
            turn.text_buf.push_str(&chunk);
        }
        out.push(ChatBody::AssistantText { message_id: id, text: chunk, complete: false, parent_tool_use_id: None });
        out
    }

    fn on_thought_chunk(&mut self, update: &Value) -> Vec<ChatBody> {
        let Some(chunk) = extract_content_text(update.get("content")) else { return Vec::new() };
        if chunk.is_empty() {
            return Vec::new();
        }
        let id = self.ensure_thinking_id();
        if let Some(turn) = &mut self.turn {
            turn.thinking_buf.push_str(&chunk);
        }
        vec![ChatBody::AssistantThinking { message_id: id, text: chunk, complete: false, parent_tool_use_id: None }]
    }

    fn on_tool_call(&mut self, update: &Value) -> Vec<ChatBody> {
        let mut out = self.flush_streams();
        let Some(tool_use_id) = update.get("toolCallId").and_then(Value::as_str).map(String::from) else {
            return out;
        };
        let (name, input) = tool_call_input(update);
        out.push(ChatBody::ToolUse { tool_use_id, name, input, parent_tool_use_id: None });
        out
    }

    fn on_tool_call_update(&mut self, update: &Value) -> Vec<ChatBody> {
        let Some(status) = update.get("status").and_then(Value::as_str) else { return Vec::new() };
        if !matches!(status, "completed" | "failed") {
            return Vec::new();
        }
        let Some(tool_use_id) = update.get("toolCallId").and_then(Value::as_str) else { return Vec::new() };
        if !self.completed_tools.insert(tool_use_id.to_owned()) {
            return Vec::new();
        }
        let is_error = status == "failed";
        let output = extract_tool_output(update);
        let summary = update
            .get("rawOutput")
            .and_then(|raw| raw.get("exit_code").or_else(|| raw.get("exitCode")))
            .and_then(Value::as_i64)
            .map(|code| format!("Exit code {code}"));
        vec![ChatBody::tool_result(tool_use_id, is_error, &output, summary, None)]
    }

    fn reply(&mut self, id: u32, result: Option<&Value>, error: Option<&Value>) -> Vec<ChatBody> {
        let is_turn = self.turn.as_ref().is_some_and(|turn| turn.request_id == id);
        if !is_turn {
            return Vec::new();
        }
        let mut out = self.flush_streams();
        let turn = self.turn.take().expect("turn was checked");
        let duration_ms = turn.started_at.elapsed().as_millis() as u64;
        if let Some(error) = error {
            let message = error
                .get("message")
                .and_then(Value::as_str)
                .unwrap_or("Antigravity returned an error.")
                .to_owned();
            out.push(ChatBody::notice(NoticeKind::Warning, message));
            out.push(ChatBody::TurnFinished {
                usage: TurnUsage::default(),
                duration_ms,
                outcome: TurnOutcome::Failed,
                cost_usd: None,
                context: self.context,
            });
            return out;
        }
        let parsed: Option<PromptReply> = result.and_then(|value| serde_json::from_value(value.clone()).ok());
        let outcome = match parsed.as_ref().and_then(|reply| reply.stop_reason.as_deref()) {
            Some("cancelled") => TurnOutcome::Interrupted,
            _ if turn.interrupted => TurnOutcome::Interrupted,
            _ => TurnOutcome::Completed,
        };
        let usage = parsed
            .and_then(|reply| reply.usage)
            .map(|u| TurnUsage {
                input_tokens: u.input_tokens,
                cache_creation_input_tokens: u.cached_write_tokens,
                cache_read_input_tokens: u.cached_read_tokens,
                output_tokens: u.output_tokens,
            })
            .unwrap_or_default();
        out.push(ChatBody::TurnFinished {
            usage,
            duration_ms,
            outcome,
            cost_usd: None,
            context: self.context,
        });
        out
    }

    fn ensure_text_id(&mut self) -> String {
        if let Some(id) = self.turn.as_ref().and_then(|turn| turn.text_id.clone()) {
            return id;
        }
        self.next_message += 1;
        let id = format!("agy-msg-{}", self.next_message);
        if let Some(turn) = &mut self.turn {
            turn.text_id = Some(id.clone());
        }
        id
    }

    fn ensure_thinking_id(&mut self) -> String {
        if let Some(id) = self.turn.as_ref().and_then(|turn| turn.thinking_id.clone()) {
            return id;
        }
        self.next_message += 1;
        let id = format!("agy-think-{}", self.next_message);
        if let Some(turn) = &mut self.turn {
            turn.thinking_id = Some(id.clone());
        }
        id
    }

    fn flush_thinking(&mut self) -> Vec<ChatBody> {
        let Some(turn) = &mut self.turn else { return Vec::new() };
        let Some(id) = turn.thinking_id.take() else { return Vec::new() };
        let text = std::mem::take(&mut turn.thinking_buf);
        vec![ChatBody::AssistantThinking { message_id: id, text, complete: true, parent_tool_use_id: None }]
    }

    fn flush_streams(&mut self) -> Vec<ChatBody> {
        let mut out = self.flush_thinking();
        if let Some(turn) = &mut self.turn {
            if let Some(id) = turn.text_id.take() {
                let text = std::mem::take(&mut turn.text_buf);
                out.push(ChatBody::AssistantText { message_id: id, text, complete: true, parent_tool_use_id: None });
            }
        }
        out
    }

    async fn send(&mut self, message: Value) -> io::Result<()> {
        let line = format!("{message}\n");
        self.input.write_all(line.as_bytes()).await?;
        self.input.flush().await
    }
}

fn permission_options(options: Option<&Value>) -> (String, String) {
    let mut allow = "allow".to_owned();
    let mut deny = "deny".to_owned();
    if let Some(items) = options.and_then(Value::as_array) {
        for item in items {
            let Some(option_id) = item.get("optionId").and_then(Value::as_str) else { continue };
            match item.get("kind").and_then(Value::as_str) {
                Some("allow_once") => allow = option_id.to_owned(),
                Some("reject_once") => deny = option_id.to_owned(),
                _ => {}
            }
        }
    }
    (allow, deny)
}

fn tool_call_input(tool_call: &Value) -> (String, ToolInput) {
    let raw_name = tool_call
        .get("name")
        .and_then(Value::as_str)
        .or_else(|| tool_call.get("title").and_then(Value::as_str))
        .unwrap_or("tool");
    let args = tool_call
        .get("args")
        .or_else(|| tool_call.get("rawInput"))
        .unwrap_or(&Value::Null);
    match raw_name {
        "run_command" => {
            let command = str_field(args, &["CommandLine", "command"]).unwrap_or_default();
            let description = str_field(args, &["toolSummary", "description"]);
            ("Bash".to_owned(), ToolInput::Bash { command, description })
        }
        "read_file" | "view_file" => {
            let file_path = str_field(args, &["Path", "AbsolutePath", "file_path"]).unwrap_or_default();
            ("Read".to_owned(), ToolInput::Read { file_path })
        }
        "write_file" | "write_to_file" => {
            let file_path = str_field(args, &["Path", "TargetFile", "file_path"]).unwrap_or_default();
            let content = str_field(args, &["Content", "CodeContent", "content"]).unwrap_or_default();
            ("Write".to_owned(), ToolInput::Write { file_path, content })
        }
        "edit_file" | "replace_file_content" => {
            let file_path = str_field(args, &["Path", "TargetFile", "file_path"]).unwrap_or_default();
            let old_string = str_field(args, &["Target", "TargetContent", "old_string"]).unwrap_or_default();
            let new_string = str_field(args, &["Replacement", "ReplacementContent", "new_string"]).unwrap_or_default();
            ("Edit".to_owned(), ToolInput::Edit { file_path, old_string, new_string, replace_all: false })
        }
        "grep_search" | "find_by_name" => {
            let pattern = str_field(args, &["Query", "Pattern", "pattern"]).unwrap_or_default();
            let path = str_field(args, &["SearchPath", "SearchDirectory", "path"]);
            let label = if raw_name == "grep_search" { "Grep" } else { "Glob" };
            (label.to_owned(), ToolInput::Search { name: label.to_owned(), pattern, path })
        }
        "search_web" => {
            let target = str_field(args, &["query"]).unwrap_or_default();
            ("WebSearch".to_owned(), ToolInput::Web { name: "WebSearch".to_owned(), target })
        }
        _ => (raw_name.to_owned(), ToolInput::of(raw_name, args)),
    }
}

fn str_field(value: &Value, keys: &[&str]) -> Option<String> {
    keys.iter().find_map(|key| value.get(*key).and_then(Value::as_str)).map(String::from)
}

fn extract_content_text(content: Option<&Value>) -> Option<String> {
    let content = content?;
    if let Some(text) = content.get("text").and_then(Value::as_str) {
        return Some(text.to_owned());
    }
    if let Some(text) = content.as_str() {
        return Some(text.to_owned());
    }
    None
}

fn extract_tool_output(update: &Value) -> String {
    if let Some(output) = update.get("rawOutput").and_then(|raw| raw.get("output")).and_then(Value::as_str) {
        return output.to_owned();
    }
    if let Some(items) = update.get("content").and_then(Value::as_array) {
        let joined: Vec<String> = items
            .iter()
            .filter_map(|item| {
                item.get("content")
                    .and_then(|inner| inner.get("text"))
                    .or_else(|| item.get("text"))
                    .and_then(Value::as_str)
                    .map(String::from)
            })
            .collect();
        if !joined.is_empty() {
            return joined.join("\n");
        }
    }
    String::new()
}

async fn emit(events: &mpsc::Sender<ChatBody>, body: ChatBody) -> io::Result<()> {
    events.send(body).await.map_err(|_| io::Error::new(io::ErrorKind::BrokenPipe, "chat receiver closed"))
}
