use local_ip_address::list_afinet_netifas;
use rand::Rng;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{self, Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::mpsc::{sync_channel, SyncSender};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

const DEFAULT_LAN_PORT: u16 = 5287;
const MAX_BODY_BYTES: usize = 4 * 1024 * 1024;
const MAX_HEADER_BYTES: usize = 16 * 1024;
const IDLE_TIMEOUT: Duration = Duration::from_secs(15 * 60);
const SOCKET_IO_TIMEOUT: Duration = Duration::from_secs(5);
const REQUEST_READ_DEADLINE: Duration = Duration::from_secs(10);
const MAX_CONCURRENT_REQUESTS: usize = 4;
const PER_IP_WINDOW: Duration = Duration::from_secs(60);
const PER_IP_MAX_FAILURES: usize = 5;
const GLOBAL_MAX_FAILURES: usize = 20;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LanSyncSnapshot {
    pub progress_raw: String,
    pub study_times: Value,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LanSyncStatus {
    pub active: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hosts: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub port: Option<u16>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pin: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub revision: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub synced_at: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub synced_count: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub snapshot: Option<LanSyncSnapshot>,
}

impl LanSyncStatus {
    fn inactive() -> Self {
        Self {
            active: false,
            hosts: None,
            port: None,
            pin: None,
            revision: None,
            synced_at: None,
            synced_count: None,
            snapshot: None,
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LanMergeRequestEvent {
    req_id: u64,
    current_progress_raw: String,
    current_study_times: Value,
    incoming_progress_raw: String,
    incoming_study_times: Value,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LanMergeResponse {
    pub req_id: u64,
    pub ok: bool,
    pub progress_raw: Option<String>,
    pub study_times: Option<Value>,
    pub error: Option<String>,
}

struct Session {
    id: u64,
    pin: String,
    port: u16,
    progress_raw: String,
    study_times: Value,
    revision: u64,
    synced_at: Option<u64>,
    synced_count: u64,
    last_activity: Instant,
}

#[derive(Default)]
struct RateLimiter {
    per_ip: HashMap<IpAddr, Vec<Instant>>,
    global_failures: usize,
}

enum FailureOutcome {
    Allow404,
    RateLimitedIp,
    LockoutGlobal,
}

impl RateLimiter {
    fn prune_ip(&mut self, ip: IpAddr, now: Instant) -> usize {
        if let Some(list) = self.per_ip.get_mut(&ip) {
            list.retain(|&t| now.saturating_duration_since(t) < PER_IP_WINDOW);
            let len = list.len();
            if len == 0 {
                self.per_ip.remove(&ip);
            }
            len
        } else {
            0
        }
    }

    fn is_ip_limited(&mut self, ip: IpAddr) -> bool {
        let now = Instant::now();
        self.prune_ip(ip, now) >= PER_IP_MAX_FAILURES
    }

    fn record_failure(&mut self, ip: IpAddr) -> FailureOutcome {
        let now = Instant::now();
        self.global_failures = self.global_failures.saturating_add(1);
        let list = self.per_ip.entry(ip).or_default();
        list.retain(|&t| now.saturating_duration_since(t) < PER_IP_WINDOW);
        list.push(now);
        let ip_count = list.len();
        if self.global_failures >= GLOBAL_MAX_FAILURES {
            FailureOutcome::LockoutGlobal
        } else if ip_count > PER_IP_MAX_FAILURES {
            FailureOutcome::RateLimitedIp
        } else {
            FailureOutcome::Allow404
        }
    }
}

struct Inner {
    session: Option<Session>,
    stop_flag: Option<Arc<AtomicBool>>,
    bound_port: Option<u16>,
    next_session_id: u64,
    next_req_id: u64,
    pending_merges: HashMap<u64, SyncSender<LanMergeResponse>>,
    acceptor: Option<JoinHandle<()>>,
    watchdog: Option<JoinHandle<()>>,
}

#[derive(Clone)]
pub struct LanSyncState {
    shared: Arc<(Mutex<Inner>, Condvar)>,
    start_lock: Arc<Mutex<()>>,
}

impl Default for LanSyncState {
    fn default() -> Self {
        Self {
            shared: Arc::new((
                Mutex::new(Inner {
                    session: None,
                    stop_flag: None,
                    bound_port: None,
                    next_session_id: 1,
                    next_req_id: 1,
                    pending_merges: HashMap::new(),
                    acceptor: None,
                    watchdog: None,
                }),
                Condvar::new(),
            )),
            start_lock: Arc::new(Mutex::new(())),
        }
    }
}

struct ActiveRequestGuard {
    counter: Arc<AtomicUsize>,
}

impl Drop for ActiveRequestGuard {
    fn drop(&mut self) {
        self.counter.fetch_sub(1, Ordering::AcqRel);
    }
}

fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

/// Cross-platform LAN peer allowlist (aligned with Android CourseAudio/StudyProgress,
/// Node lan-sync.cjs, and BackupDialog.vue):
/// - Allows RFC1918 private IPv4 (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16) and loopback (127.0.0.0/8).
/// - Allows IPv6 loopback (::1), ULA (fc00::/7), and IPv4-mapped RFC1918/loopback addresses.
/// - Explicitly rejects carrier-grade NAT (100.64.0.0/10), APIPA link-local (169.254.0.0/16),
///   benchmark/proxy TUN (198.18.0.0/15), and public routable addresses.
pub fn is_allowed_lan_peer(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => v4.is_private() || v4.is_loopback(),
        IpAddr::V6(v6) => {
            if v6.is_loopback() {
                return true;
            }
            if let Some(v4) = v6.to_ipv4_mapped() {
                return v4.is_private() || v4.is_loopback();
            }
            let seg0 = v6.segments()[0];
            // Unique Local Address (fc00::/7)
            (seg0 & 0xfe00) == 0xfc00
        }
    }
}

pub fn is_allowed_origin(origin: &str) -> bool {
    let lower = origin.trim().to_ascii_lowercase();
    if matches!(
        lower.as_str(),
        "tauri://localhost"
            | "http://tauri.localhost"
            | "https://tauri.localhost"
            | "capacitor://localhost"
            | "http://localhost"
            | "https://localhost"
    ) {
        return true;
    }
    let Some(rest) = lower
        .strip_prefix("http://")
        .or_else(|| lower.strip_prefix("https://"))
    else {
        return false;
    };
    let host_port = rest.split('/').next().unwrap_or("");
    let host = if let Some(after) = host_port.strip_prefix('[') {
        after.split(']').next().unwrap_or("")
    } else {
        host_port.split(':').next().unwrap_or("")
    };
    if host == "localhost" {
        return true;
    }
    match host.parse::<IpAddr>() {
        Ok(ip) => is_allowed_lan_peer(ip),
        Err(_) => false,
    }
}

fn lan_address_rank(v4: Ipv4Addr) -> u8 {
    let o = v4.octets();
    if o[0] == 192 && o[1] == 168 {
        0
    } else if o[0] == 10 {
        1
    } else if o[0] == 172 && o[1] == 17 && o[2] == 0 && o[3] == 1 {
        // Common Docker default bridge deprioritized
        3
    } else {
        2
    }
}

fn lan_addresses() -> Vec<String> {
    let mut v4s: Vec<Ipv4Addr> = Vec::new();
    if let Ok(list) = list_afinet_netifas() {
        for (_name, addr) in list {
            if let IpAddr::V4(v4) = addr {
                if v4.is_private() && !v4s.contains(&v4) {
                    v4s.push(v4);
                }
            }
        }
    }
    v4s.sort_by_key(|ip| (lan_address_rank(*ip), *ip));
    v4s.into_iter().map(|ip| ip.to_string()).collect()
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn status_from_session(session: &Session, since: Option<u64>) -> LanSyncStatus {
    let include_snapshot = matches!(since, Some(rev) if session.revision > rev);
    LanSyncStatus {
        active: true,
        hosts: Some(lan_addresses()),
        port: Some(session.port),
        pin: Some(session.pin.clone()),
        revision: Some(session.revision),
        synced_at: session.synced_at,
        synced_count: Some(session.synced_count),
        snapshot: include_snapshot.then(|| LanSyncSnapshot {
            progress_raw: session.progress_raw.clone(),
            study_times: session.study_times.clone(),
        }),
    }
}

fn reason_phrase(status: u16) -> &'static str {
    match status {
        200 => "OK",
        204 => "No Content",
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        408 => "Request Timeout",
        413 => "Payload Too Large",
        429 => "Too Many Requests",
        431 => "Request Header Fields Too Large",
        500 => "Internal Server Error",
        503 => "Service Unavailable",
        504 => "Gateway Timeout",
        _ => "Error",
    }
}

fn write_http_response(
    stream: &mut TcpStream,
    status: u16,
    content_type: Option<&str>,
    body: &[u8],
    cors_origin: Option<&str>,
    extra_headers: &[(&str, &str)],
) {
    let mut head = format!(
        "HTTP/1.1 {} {}\r\nContent-Length: {}\r\nConnection: close\r\n",
        status,
        reason_phrase(status),
        body.len()
    );
    if let Some(ct) = content_type {
        head.push_str(&format!("Content-Type: {}\r\n", ct));
    }
    if let Some(origin) = cors_origin {
        head.push_str(&format!(
            "Access-Control-Allow-Origin: {}\r\nVary: Origin\r\nAccess-Control-Allow-Methods: POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\n",
            origin
        ));
    }
    for (k, v) in extra_headers {
        head.push_str(&format!("{}: {}\r\n", k, v));
    }
    head.push_str("\r\n");
    let _ = stream.write_all(head.as_bytes());
    if !body.is_empty() {
        let _ = stream.write_all(body);
    }
    let _ = stream.flush();
}

fn write_json(
    stream: &mut TcpStream,
    status: u16,
    body: &Value,
    cors_origin: Option<&str>,
    extra_headers: &[(&str, &str)],
) {
    let bytes = serde_json::to_vec(body).unwrap_or_else(|_| b"{}".to_vec());
    write_http_response(
        stream,
        status,
        Some("application/json; charset=utf-8"),
        &bytes,
        cors_origin,
        extra_headers,
    );
}

enum ParseError {
    Timeout,
    HeaderTooLarge,
    BadRequest,
    PayloadTooLarge,
}

struct ParsedRequest {
    method: String,
    path: String,
    origin: Option<String>,
    body: Vec<u8>,
}

fn find_header_end(buf: &[u8]) -> Option<(usize, usize)> {
    if let Some(pos) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
        return Some((pos, pos + 4));
    }
    if let Some(pos) = buf.windows(2).position(|w| w == b"\n\n") {
        return Some((pos, pos + 2));
    }
    None
}

fn read_with_deadline(
    stream: &mut TcpStream,
    out: &mut Vec<u8>,
    max_len: usize,
    deadline: Instant,
    stop_flag: &AtomicBool,
    stop_predicate: impl Fn(&[u8]) -> bool,
) -> Result<(), ParseError> {
    let mut chunk = [0u8; 4096];
    loop {
        if stop_predicate(out) {
            return Ok(());
        }
        if out.len() >= max_len {
            return Ok(());
        }
        if stop_flag.load(Ordering::Acquire) || Instant::now() >= deadline {
            return Err(ParseError::Timeout);
        }
        let remain = (max_len - out.len()).min(chunk.len());
        match stream.read(&mut chunk[..remain]) {
            Ok(0) => return Ok(()),
            Ok(n) => out.extend_from_slice(&chunk[..n]),
            Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
            Err(e)
                if e.kind() == io::ErrorKind::WouldBlock
                    || e.kind() == io::ErrorKind::TimedOut =>
            {
                return Err(ParseError::Timeout);
            }
            Err(_) => return Err(ParseError::BadRequest),
        }
    }
}

fn decode_chunked_body(
    stream: &mut TcpStream,
    initial: &[u8],
    deadline: Instant,
    stop_flag: &AtomicBool,
) -> Result<Vec<u8>, ParseError> {
    let mut raw = initial.to_vec();
    let mut decoded = Vec::new();
    let mut cursor = 0usize;
    let mut tmp = [0u8; 8192];

    loop {
        // Ensure we have a chunk-size line
        let line_end = loop {
            if let Some(pos) = raw[cursor..].windows(2).position(|w| w == b"\r\n") {
                break cursor + pos;
            }
            if raw.len() - cursor > 1024 {
                return Err(ParseError::BadRequest);
            }
            if stop_flag.load(Ordering::Acquire) || Instant::now() >= deadline {
                return Err(ParseError::Timeout);
            }
            match stream.read(&mut tmp) {
                Ok(0) => return Err(ParseError::BadRequest),
                Ok(n) => raw.extend_from_slice(&tmp[..n]),
                Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
                Err(e)
                    if e.kind() == io::ErrorKind::WouldBlock
                        || e.kind() == io::ErrorKind::TimedOut =>
                {
                    return Err(ParseError::Timeout);
                }
                Err(_) => return Err(ParseError::BadRequest),
            }
        };

        let size_line = std::str::from_utf8(&raw[cursor..line_end])
            .map_err(|_| ParseError::BadRequest)?
            .split(';')
            .next()
            .unwrap_or("")
            .trim();
        let chunk_size =
            usize::from_str_radix(size_line, 16).map_err(|_| ParseError::BadRequest)?;
        cursor = line_end + 2;

        if chunk_size == 0 {
            return Ok(decoded);
        }
        if decoded.len().saturating_add(chunk_size) > MAX_BODY_BYTES {
            return Err(ParseError::PayloadTooLarge);
        }

        let needed = cursor + chunk_size + 2;
        while raw.len() < needed {
            if stop_flag.load(Ordering::Acquire) || Instant::now() >= deadline {
                return Err(ParseError::Timeout);
            }
            match stream.read(&mut tmp) {
                Ok(0) => return Err(ParseError::BadRequest),
                Ok(n) => raw.extend_from_slice(&tmp[..n]),
                Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
                Err(e)
                    if e.kind() == io::ErrorKind::WouldBlock
                        || e.kind() == io::ErrorKind::TimedOut =>
                {
                    return Err(ParseError::Timeout);
                }
                Err(_) => return Err(ParseError::BadRequest),
            }
        }
        decoded.extend_from_slice(&raw[cursor..cursor + chunk_size]);
        if &raw[cursor + chunk_size..cursor + chunk_size + 2] != b"\r\n" {
            return Err(ParseError::BadRequest);
        }
        cursor += chunk_size + 2;
        if cursor > 65536 {
            raw.drain(..cursor);
            cursor = 0;
        }
    }
}

fn read_http_request(
    stream: &mut TcpStream,
    stop_flag: &AtomicBool,
) -> Result<ParsedRequest, ParseError> {
    let deadline = Instant::now() + REQUEST_READ_DEADLINE;
    let mut buf = Vec::with_capacity(1024);
    read_with_deadline(
        stream,
        &mut buf,
        MAX_HEADER_BYTES + 1,
        deadline,
        stop_flag,
        |b| find_header_end(b).is_some(),
    )?;

    let Some((header_end, body_start)) = find_header_end(&buf) else {
        if buf.len() > MAX_HEADER_BYTES {
            return Err(ParseError::HeaderTooLarge);
        }
        return Err(ParseError::BadRequest);
    };
    if header_end > MAX_HEADER_BYTES {
        return Err(ParseError::HeaderTooLarge);
    }

    let head_str = std::str::from_utf8(&buf[..header_end]).map_err(|_| ParseError::BadRequest)?;
    let mut lines = head_str.lines();
    let req_line = lines.next().ok_or(ParseError::BadRequest)?;
    let mut parts = req_line.split_whitespace();
    let method = parts.next().ok_or(ParseError::BadRequest)?.to_ascii_uppercase();
    let raw_target = parts.next().ok_or(ParseError::BadRequest)?;
    let _version = parts.next().ok_or(ParseError::BadRequest)?;
    let path = raw_target.split('?').next().unwrap_or("").to_string();

    let mut origin: Option<String> = None;
    let mut content_length: Option<usize> = None;
    let mut is_chunked = false;
    let mut expect_continue = false;

    for line in lines {
        let Some((name, val)) = line.split_once(':') else {
            continue;
        };
        let key = name.trim().to_ascii_lowercase();
        let val = val.trim();
        match key.as_str() {
            "origin" => origin = Some(val.to_string()),
            "content-length" => {
                let parsed = val.parse::<usize>().map_err(|_| ParseError::BadRequest)?;
                content_length = Some(parsed);
            }
            "transfer-encoding" if val.to_ascii_lowercase().contains("chunked") => {
                is_chunked = true;
            }
            "expect" if val.eq_ignore_ascii_case("100-continue") => {
                expect_continue = true;
            }
            _ => {}
        }
    }

    if let Some(len) = content_length {
        if len > MAX_BODY_BYTES {
            return Err(ParseError::PayloadTooLarge);
        }
    }

    if expect_continue && method == "POST" {
        let _ = stream.write_all(b"HTTP/1.1 100 Continue\r\n\r\n");
        let _ = stream.flush();
    }

    let initial_body = &buf[body_start..];
    let body = if method != "POST" {
        Vec::new()
    } else if is_chunked {
        decode_chunked_body(stream, initial_body, deadline, stop_flag)?
    } else if let Some(expected_len) = content_length {
        if initial_body.len() > expected_len {
            initial_body[..expected_len].to_vec()
        } else {
            let mut body_buf = Vec::with_capacity(expected_len);
            body_buf.extend_from_slice(initial_body);
            read_with_deadline(
                stream,
                &mut body_buf,
                expected_len,
                deadline,
                stop_flag,
                |b| b.len() >= expected_len,
            )?;
            if body_buf.len() < expected_len {
                return Err(ParseError::Timeout);
            }
            body_buf
        }
    } else {
        if initial_body.len() > MAX_BODY_BYTES {
            return Err(ParseError::PayloadTooLarge);
        }
        initial_body.to_vec()
    };

    Ok(ParsedRequest {
        method,
        path,
        origin,
        body,
    })
}

impl LanSyncState {
    pub fn status(&self, since: Option<u64>) -> LanSyncStatus {
        let (lock, _) = &*self.shared;
        let Ok(guard) = lock.lock() else {
            return LanSyncStatus::inactive();
        };
        if let Some(session) = guard.session.as_ref() {
            if session.last_activity.elapsed() > IDLE_TIMEOUT {
                drop(guard);
                self.stop();
                return LanSyncStatus::inactive();
            }
            return status_from_session(session, since);
        }
        LanSyncStatus::inactive()
    }

    pub fn respond_merge(&self, resp: LanMergeResponse) {
        let (lock, _) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            if let Some(sender) = guard.pending_merges.remove(&resp.req_id) {
                let _ = sender.send(resp);
            }
        }
    }

    pub fn stop(&self) -> LanSyncStatus {
        let (lock, cvar) = &*self.shared;
        let (stop_flag, bound_port, acceptor, watchdog, pending) = {
            let Ok(mut guard) = lock.lock() else {
                return LanSyncStatus::inactive();
            };
            guard.session = None;
            let stop_flag = guard.stop_flag.take();
            let bound_port = guard.bound_port.take();
            let acceptor = guard.acceptor.take();
            let watchdog = guard.watchdog.take();
            let pending: Vec<_> = guard.pending_merges.drain().collect();
            if let Some(ref flag) = stop_flag {
                flag.store(true, Ordering::Release);
            }
            cvar.notify_all();
            (stop_flag, bound_port, acceptor, watchdog, pending)
        };

        for (req_id, tx) in pending {
            let _ = tx.send(LanMergeResponse {
                req_id,
                ok: false,
                progress_raw: None,
                study_times: None,
                error: Some("局域网同步已关闭".to_string()),
            });
        }

        if let Some(flag) = stop_flag {
            flag.store(true, Ordering::Release);
        }
        if let Some(port) = bound_port {
            let addr = SocketAddr::from(([127, 0, 0, 1], port));
            let _ = TcpStream::connect_timeout(&addr, Duration::from_millis(120));
        }

        let current_tid = thread::current().id();
        if let Some(a) = acceptor {
            if a.thread().id() != current_tid {
                let _ = a.join();
            }
        }
        if let Some(w) = watchdog {
            if w.thread().id() != current_tid {
                let _ = w.join();
            }
        }
        LanSyncStatus::inactive()
    }

    pub fn start(
        &self,
        app: Option<AppHandle>,
        progress_raw: String,
        study_times: Value,
    ) -> Result<LanSyncStatus, String> {
        self.start_on_port(app, progress_raw, study_times, DEFAULT_LAN_PORT)
    }

    pub fn start_on_port(
        &self,
        app: Option<AppHandle>,
        progress_raw: String,
        study_times: Value,
        port: u16,
    ) -> Result<LanSyncStatus, String> {
        let _start_guard = self
            .start_lock
            .lock()
            .map_err(|_| "同步启动锁异常".to_string())?;

        if progress_raw.trim().is_empty() || progress_raw.len() > MAX_BODY_BYTES {
            return Err("当前学习进度格式无效，无法开启同步".to_string());
        }
        let clean_times = if study_times.is_object() {
            study_times
        } else {
            json!({})
        };

        // Check if an active session already exists.
        {
            let (lock, _) = &*self.shared;
            let mut guard = lock.lock().map_err(|_| "同步锁异常".to_string())?;
            if let Some(session) = guard.session.as_mut() {
                session.last_activity = Instant::now();
                if session.synced_count > 0 {
                    // Never overwrite already-synced phone progress with stale desktop state.
                    // Attempt to merge via frontend bridge if available, else return snapshot intact.
                    let existing_raw = session.progress_raw.clone();
                    let existing_times = session.study_times.clone();
                    let session_id = session.id;
                    if existing_raw == progress_raw {
                        return Ok(status_from_session(session, Some(0)));
                    }
                    if let Some(app_handle) = app.as_ref() {
                        let id = guard.next_req_id;
                        guard.next_req_id += 1;
                        let (tx, rx) = sync_channel(1);
                        guard.pending_merges.insert(id, tx);
                        let payload = LanMergeRequestEvent {
                            req_id: id,
                            current_progress_raw: existing_raw,
                            current_study_times: existing_times,
                            incoming_progress_raw: progress_raw,
                            incoming_study_times: clean_times,
                        };
                        drop(guard);
                        if app_handle.emit("hiyori:lan-sync-merge", payload).is_ok() {
                            if let Ok(resp) = rx.recv_timeout(Duration::from_secs(10)) {
                                if resp.ok {
                                    if let Some(merged_raw) = resp.progress_raw {
                                        let merged_times = resp
                                            .study_times
                                            .filter(|v| v.is_object())
                                            .unwrap_or_else(|| json!({}));
                                        let mut g =
                                            lock.lock().map_err(|_| "同步锁异常".to_string())?;
                                        if let Some(sess) = g.session.as_mut() {
                                            if sess.id == session_id {
                                                if sess.progress_raw != merged_raw {
                                                    sess.revision += 1;
                                                }
                                                sess.progress_raw = merged_raw;
                                                sess.study_times = merged_times;
                                                sess.last_activity = Instant::now();
                                                return Ok(status_from_session(sess, Some(0)));
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        if let Ok(mut g) = lock.lock() {
                            g.pending_merges.remove(&id);
                            if let Some(sess) = g.session.as_ref() {
                                return Ok(status_from_session(sess, Some(0)));
                            }
                        }
                        return Err("局域网同步已关闭".to_string());
                    }
                    return Ok(status_from_session(session, Some(0)));
                }
                session.progress_raw = progress_raw;
                session.study_times = clean_times;
                return Ok(status_from_session(session, None));
            }
        }

        let listener = match TcpListener::bind(("0.0.0.0", port)) {
            Ok(l) => l,
            Err(e) if e.kind() == io::ErrorKind::AddrInUse => {
                return Err(format!(
                    "端口 {} 已被占用，请先关闭离线音频共享窗口后再试",
                    port
                ));
            }
            Err(e) => {
                return Err(format!("无法启动局域网同步服务: {}", e));
            }
        };
        let bound_port = listener.local_addr().map(|a| a.port()).unwrap_or(port);

        let pin = format!(
            "{:08}",
            rand::thread_rng().gen_range(10_000_000u32..100_000_000u32)
        );
        let expected_path = format!("/{}/api/sync", pin);
        let stop_flag = Arc::new(AtomicBool::new(false));
        let rate_limiter = Arc::new(Mutex::new(RateLimiter::default()));
        let active_requests = Arc::new(AtomicUsize::new(0));

        let (session_id, initial_status) = {
            let (lock, _) = &*self.shared;
            let mut guard = lock.lock().map_err(|_| "同步锁异常".to_string())?;
            let sid = guard.next_session_id;
            guard.next_session_id += 1;
            let session = Session {
                id: sid,
                pin,
                port: bound_port,
                progress_raw,
                study_times: clean_times,
                revision: 1,
                synced_at: None,
                synced_count: 0,
                last_activity: Instant::now(),
            };
            let initial_status = status_from_session(&session, None);
            guard.session = Some(session);
            guard.stop_flag = Some(Arc::clone(&stop_flag));
            guard.bound_port = Some(bound_port);
            (sid, initial_status)
        };

        let state_acceptor = self.clone();
        let stop_acceptor = Arc::clone(&stop_flag);
        let expected_acceptor = expected_path;
        let limiter_acceptor = Arc::clone(&rate_limiter);
        let active_acceptor = Arc::clone(&active_requests);
        let acceptor = thread::spawn(move || {
            for incoming in listener.incoming() {
                if stop_acceptor.load(Ordering::Acquire) {
                    break;
                }
                let Ok(mut stream) = incoming else {
                    if stop_acceptor.load(Ordering::Acquire) {
                        break;
                    }
                    continue;
                };
                if stop_acceptor.load(Ordering::Acquire) {
                    break;
                }
                let peer_ip = match stream.peer_addr() {
                    Ok(addr) => addr.ip(),
                    Err(_) => continue,
                };
                if !is_allowed_lan_peer(peer_ip) {
                    let _ = stream.set_write_timeout(Some(Duration::from_secs(2)));
                    write_json(
                        &mut stream,
                        403,
                        &json!({ "error": "仅允许局域网设备访问" }),
                        None,
                        &[],
                    );
                    continue;
                }
                let prev = active_acceptor.fetch_add(1, Ordering::AcqRel);
                if prev >= MAX_CONCURRENT_REQUESTS {
                    active_acceptor.fetch_sub(1, Ordering::AcqRel);
                    let _ = stream.set_write_timeout(Some(Duration::from_secs(2)));
                    write_json(
                        &mut stream,
                        503,
                        &json!({ "error": "同步服务繁忙，请稍后重试" }),
                        None,
                        &[],
                    );
                    continue;
                }
                let guard_counter = ActiveRequestGuard {
                    counter: Arc::clone(&active_acceptor),
                };
                let state_req = state_acceptor.clone();
                let stop_req = Arc::clone(&stop_acceptor);
                let expected_req = expected_acceptor.clone();
                let limiter_req = Arc::clone(&limiter_acceptor);
                let app_req = app.clone();
                thread::spawn(move || {
                    let _guard = guard_counter;
                    handle_lan_connection(
                        stream,
                        peer_ip,
                        session_id,
                        &expected_req,
                        &stop_req,
                        &limiter_req,
                        &state_req,
                        app_req.as_ref(),
                    );
                });
            }
        });

        let state_watchdog = self.clone();
        let watchdog = thread::spawn(move || {
            let (lock, cvar) = &*state_watchdog.shared;
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            loop {
                match guard.session.as_ref() {
                    Some(sess) if sess.id == session_id => {
                        if sess.last_activity.elapsed() > IDLE_TIMEOUT {
                            drop(guard);
                            state_watchdog.stop();
                            break;
                        }
                    }
                    _ => break,
                }
                let wait_res = cvar.wait_timeout(guard, Duration::from_secs(30));
                guard = match wait_res {
                    Ok((g, _)) => g,
                    Err(_) => break,
                };
            }
        });

        {
            let (lock, _) = &*self.shared;
            if let Ok(mut guard) = lock.lock() {
                if guard.session.as_ref().map(|s| s.id) == Some(session_id) {
                    guard.acceptor = Some(acceptor);
                    guard.watchdog = Some(watchdog);
                }
            }
        }

        Ok(initial_status)
    }
}

#[allow(clippy::too_many_arguments)]
fn handle_lan_connection(
    mut stream: TcpStream,
    peer_ip: IpAddr,
    session_id: u64,
    expected_path: &str,
    stop_flag: &AtomicBool,
    rate_limiter: &Mutex<RateLimiter>,
    state: &LanSyncState,
    app: Option<&AppHandle>,
) {
    let _ = stream.set_read_timeout(Some(SOCKET_IO_TIMEOUT));
    let _ = stream.set_write_timeout(Some(SOCKET_IO_TIMEOUT));

    let req = match read_http_request(&mut stream, stop_flag) {
        Ok(r) => r,
        Err(ParseError::PayloadTooLarge) => {
            write_json(
                &mut stream,
                413,
                &json!({ "error": "请求体积过大" }),
                None,
                &[],
            );
            return;
        }
        Err(ParseError::HeaderTooLarge) => {
            write_http_response(&mut stream, 431, None, b"", None, &[]);
            return;
        }
        Err(ParseError::Timeout) => {
            if !stop_flag.load(Ordering::Acquire) {
                write_json(
                    &mut stream,
                    408,
                    &json!({ "error": "请求超时" }),
                    None,
                    &[],
                );
            }
            return;
        }
        Err(ParseError::BadRequest) => {
            write_json(
                &mut stream,
                400,
                &json!({ "error": "无效的请求" }),
                None,
                &[],
            );
            return;
        }
    };

    // Validate Origin header if present (block public websites)
    let cors_origin = match req.origin.as_deref() {
        Some(orig) if is_allowed_origin(orig) => Some(orig),
        Some(_) => {
            write_json(
                &mut stream,
                403,
                &json!({ "error": "禁止跨站访问局域网同步" }),
                None,
                &[],
            );
            return;
        }
        None => None,
    };

    // Check per-IP throttle before verifying PIN
    if let Ok(mut lim) = rate_limiter.lock() {
        if lim.is_ip_limited(peer_ip) {
            write_json(
                &mut stream,
                429,
                &json!({ "error": "配对码尝试过于频繁，请稍后再试" }),
                cors_origin,
                &[("Retry-After", "60")],
            );
            return;
        }
    }

    if !ct_eq(req.path.as_bytes(), expected_path.as_bytes()) {
        let outcome = rate_limiter
            .lock()
            .map(|mut lim| lim.record_failure(peer_ip))
            .unwrap_or(FailureOutcome::Allow404);
        match outcome {
            FailureOutcome::LockoutGlobal => {
                write_json(
                    &mut stream,
                    429,
                    &json!({ "error": "配对码错误次数过多，已自动关闭同步" }),
                    cors_origin,
                    &[("Retry-After", "60")],
                );
                let st = state.clone();
                thread::spawn(move || {
                    st.stop();
                });
            }
            FailureOutcome::RateLimitedIp => {
                write_json(
                    &mut stream,
                    429,
                    &json!({ "error": "配对码尝试过于频繁，请稍后再试" }),
                    cors_origin,
                    &[("Retry-After", "60")],
                );
            }
            FailureOutcome::Allow404 => {
                write_http_response(&mut stream, 404, None, b"", cors_origin, &[]);
            }
        }
        return;
    }

    if req.method == "OPTIONS" {
        write_http_response(&mut stream, 204, None, b"", cors_origin, &[]);
        return;
    }
    if req.method != "POST" {
        write_json(&mut stream, 405, &json!({}), cors_origin, &[]);
        return;
    }

    let parsed: Value = match serde_json::from_slice(&req.body) {
        Ok(v) => v,
        Err(_) => {
            write_json(
                &mut stream,
                400,
                &json!({ "error": "无效的 JSON 数据" }),
                cors_origin,
                &[],
            );
            return;
        }
    };
    let Some(incoming_raw) = parsed
        .get("progressRaw")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
    else {
        write_json(
            &mut stream,
            400,
            &json!({ "error": "进度数据校验失败" }),
            cors_origin,
            &[],
        );
        return;
    };
    let incoming_times = parsed
        .get("studyTimes")
        .cloned()
        .filter(|v| v.is_object())
        .unwrap_or_else(|| json!({}));

    let Some(app_handle) = app else {
        write_json(
            &mut stream,
            500,
            &json!({ "error": "桌面合并桥接不可用" }),
            cors_origin,
            &[],
        );
        return;
    };

    let (lock, _) = &*state.shared;
    let (req_id, rx, event_payload) = {
        let Ok(mut guard) = lock.lock() else {
            write_json(
                &mut stream,
                500,
                &json!({ "error": "同步服务异常" }),
                cors_origin,
                &[],
            );
            return;
        };
        let (current_progress_raw, current_study_times) = {
            let Some(sess) = guard.session.as_mut() else {
                write_http_response(&mut stream, 404, None, b"", cors_origin, &[]);
                return;
            };
            if sess.id != session_id {
                write_http_response(&mut stream, 404, None, b"", cors_origin, &[]);
                return;
            }
            sess.last_activity = Instant::now();
            (sess.progress_raw.clone(), sess.study_times.clone())
        };
        let id = guard.next_req_id;
        guard.next_req_id += 1;
        let (tx, rx) = sync_channel(1);
        guard.pending_merges.insert(id, tx);
        let payload = LanMergeRequestEvent {
            req_id: id,
            current_progress_raw,
            current_study_times,
            incoming_progress_raw: incoming_raw,
            incoming_study_times: incoming_times,
        };
        (id, rx, payload)
    };

    if app_handle
        .emit("hiyori:lan-sync-merge", event_payload)
        .is_err()
    {
        if let Ok(mut guard) = lock.lock() {
            guard.pending_merges.remove(&req_id);
        }
        write_json(
            &mut stream,
            500,
            &json!({ "error": "无法通知桌面端合并进度" }),
            cors_origin,
            &[],
        );
        return;
    }

    match rx.recv_timeout(Duration::from_secs(15)) {
        Ok(merge_resp) if merge_resp.ok => {
            let Some(merged_raw) = merge_resp.progress_raw else {
                write_json(
                    &mut stream,
                    400,
                    &json!({ "error": "进度数据校验失败" }),
                    cors_origin,
                    &[],
                );
                return;
            };
            let merged_times = merge_resp
                .study_times
                .filter(|v| v.is_object())
                .unwrap_or_else(|| json!({}));
            let (rev, synced_at) = {
                let Ok(mut guard) = lock.lock() else {
                    write_json(
                        &mut stream,
                        500,
                        &json!({ "error": "同步服务异常" }),
                        cors_origin,
                        &[],
                    );
                    return;
                };
                let Some(sess) = guard.session.as_mut() else {
                    write_http_response(&mut stream, 404, None, b"", cors_origin, &[]);
                    return;
                };
                if sess.id != session_id {
                    write_http_response(&mut stream, 404, None, b"", cors_origin, &[]);
                    return;
                }
                let ts = now_millis();
                sess.progress_raw = merged_raw.clone();
                sess.study_times = merged_times.clone();
                sess.revision += 1;
                sess.synced_at = Some(ts);
                sess.synced_count += 1;
                sess.last_activity = Instant::now();
                (sess.revision, ts)
            };
            write_json(
                &mut stream,
                200,
                &json!({
                    "progressRaw": merged_raw,
                    "studyTimes": merged_times,
                    "revision": rev,
                    "syncedAt": synced_at,
                }),
                cors_origin,
                &[],
            );
        }
        Ok(merge_resp) => {
            write_json(
                &mut stream,
                400,
                &json!({
                    "error": merge_resp.error.unwrap_or_else(|| "进度数据校验失败".to_string())
                }),
                cors_origin,
                &[],
            );
        }
        Err(_) => {
            if let Ok(mut guard) = lock.lock() {
                guard.pending_merges.remove(&req_id);
            }
            write_json(
                &mut stream,
                504,
                &json!({ "error": "桌面端合并超时，请重试" }),
                cors_origin,
                &[],
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn send_http(port: u16, raw_req: &str) -> String {
        let mut stream = TcpStream::connect(format!("127.0.0.1:{}", port)).unwrap();
        stream
            .set_read_timeout(Some(Duration::from_secs(3)))
            .unwrap();
        stream.write_all(raw_req.as_bytes()).unwrap();
        let mut resp = String::new();
        let _ = stream.read_to_string(&mut resp);
        resp
    }

    #[test]
    fn lan_sync_lifecycle_and_pin_guard() {
        let state = LanSyncState::default();
        let status = state
            .start_on_port(None, r#"{"version":1}"#.to_string(), json!({}), 0)
            .expect("should start on ephemeral port");
        assert!(status.active);
        let pin = status.pin.clone().expect("pin must exist");
        let port = status.port.expect("port must exist");
        assert_eq!(pin.len(), 8);
        assert!(pin.bytes().all(|b| b.is_ascii_digit()));

        // Wrong PIN should return 404
        let resp = send_http(
            port,
            &format!(
                "POST /00000000/api/sync HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\nContent-Length: 2\r\n\r\n{{}}",
                port
            ),
        );
        assert!(resp.starts_with("HTTP/1.1 404"), "unexpected: {}", resp);

        let stopped = state.stop();
        assert!(!stopped.active);
        assert!(!state.status(None).active);
    }

    #[test]
    fn lan_sync_rate_limits_and_locks_out_brute_force() {
        let state = LanSyncState::default();
        let status = state
            .start_on_port(None, r#"{"version":1}"#.to_string(), json!({}), 0)
            .unwrap();
        let port = status.port.unwrap();

        // First 5 wrong PINs return 404, 6th returns 429
        for i in 0..PER_IP_MAX_FAILURES {
            let resp = send_http(
                port,
                &format!(
                    "POST /0000000{}/api/sync HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\nContent-Length: 2\r\n\r\n{{}}",
                    i, port
                ),
            );
            assert!(resp.starts_with("HTTP/1.1 404"), "attempt {}: {}", i, resp);
        }
        let limited = send_http(
            port,
            &format!(
                "POST /00000099/api/sync HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\nContent-Length: 2\r\n\r\n{{}}",
                port
            ),
        );
        assert!(
            limited.starts_with("HTTP/1.1 429"),
            "expected 429, got: {}",
            limited
        );

        // Verify global lockout unit logic across distinct IPs
        let mut limiter = RateLimiter::default();
        let mut locked = false;
        for i in 0..GLOBAL_MAX_FAILURES {
            let ip = IpAddr::V4(Ipv4Addr::new(192, 168, 1, (i as u8) + 10));
            if matches!(limiter.record_failure(ip), FailureOutcome::LockoutGlobal) {
                locked = true;
            }
        }
        assert!(locked, "global lockout must trigger at threshold");
        state.stop();
    }

    #[test]
    fn lan_sync_private_ip_and_origin_guards() {
        assert!(is_allowed_lan_peer("192.168.1.25".parse().unwrap()));
        assert!(is_allowed_lan_peer("10.0.0.5".parse().unwrap()));
        assert!(is_allowed_lan_peer("172.16.4.2".parse().unwrap()));
        assert!(is_allowed_lan_peer("172.31.255.1".parse().unwrap()));
        assert!(is_allowed_lan_peer("127.0.0.1".parse().unwrap()));
        assert!(is_allowed_lan_peer("::1".parse().unwrap()));
        assert!(is_allowed_lan_peer("::ffff:192.168.1.5".parse().unwrap()));
        assert!(!is_allowed_lan_peer("8.8.8.8".parse().unwrap()));
        assert!(!is_allowed_lan_peer("198.18.0.1".parse().unwrap()));
        assert!(!is_allowed_lan_peer("100.64.0.1".parse().unwrap()));
        assert!(!is_allowed_lan_peer("100.127.255.254".parse().unwrap()));
        assert!(!is_allowed_lan_peer("169.254.1.1".parse().unwrap()));
        assert!(!is_allowed_lan_peer("172.15.255.255".parse().unwrap()));
        assert!(!is_allowed_lan_peer("172.32.0.1".parse().unwrap()));
        assert!(!is_allowed_lan_peer("::ffff:100.64.0.1".parse().unwrap()));

        assert!(is_allowed_origin("http://127.0.0.1:5299"));
        assert!(is_allowed_origin("http://192.168.1.5:5286"));
        assert!(is_allowed_origin("tauri://localhost"));
        assert!(is_allowed_origin("capacitor://localhost"));
        assert!(!is_allowed_origin("https://evil.example"));
        assert!(!is_allowed_origin("http://8.8.8.8:8080"));
        assert!(!is_allowed_origin("http://100.64.0.1:5286"));
        assert!(!is_allowed_origin("http://169.254.1.1:5286"));
    }

    #[test]
    fn lan_sync_rejects_oversized_413_bad_origin_403_and_bad_json_400() {
        let state = LanSyncState::default();
        let status = state
            .start_on_port(None, r#"{"version":1}"#.to_string(), json!({}), 0)
            .unwrap();
        let pin = status.pin.unwrap();
        let port = status.port.unwrap();

        // Oversized Content-Length rejected immediately with 413
        let resp_413 = send_http(
            port,
            &format!(
                "POST /{}/api/sync HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nContent-Length: 99999999\r\nConnection: close\r\n\r\n",
                pin, port
            ),
        );
        assert!(resp_413.starts_with("HTTP/1.1 413"), "got: {}", resp_413);

        // External Origin rejected with 403
        let resp_403 = send_http(
            port,
            &format!(
                "POST /{}/api/sync HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nOrigin: https://evil.example\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{{}}",
                pin, port
            ),
        );
        assert!(resp_403.starts_with("HTTP/1.1 403"), "got: {}", resp_403);

        // Malformed JSON rejected with 400
        let resp_400 = send_http(
            port,
            &format!(
                "POST /{}/api/sync HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nContent-Length: 3\r\nConnection: close\r\n\r\nnot",
                pin, port
            ),
        );
        assert!(resp_400.starts_with("HTTP/1.1 400"), "got: {}", resp_400);

        state.stop();
    }

    #[test]
    fn lan_sync_stop_does_not_deadlock_on_slowloris() {
        let state = LanSyncState::default();
        let status = state
            .start_on_port(None, r#"{"version":1}"#.to_string(), json!({}), 0)
            .unwrap();
        let pin = status.pin.unwrap();
        let port = status.port.unwrap();

        // Keep an incomplete Slowloris POST connection open without closing
        let mut slow = TcpStream::connect(format!("127.0.0.1:{}", port)).unwrap();
        slow.write_all(
            format!(
                "POST /{}/api/sync HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nContent-Length: 100000\r\n\r\npartial",
                pin, port
            )
            .as_bytes(),
        )
        .unwrap();
        thread::sleep(Duration::from_millis(50));

        let t0 = Instant::now();
        let stopped = state.stop();
        assert!(!stopped.active);
        assert!(
            t0.elapsed() < Duration::from_millis(500),
            "stop() must not hang on slow clients, took {:?}",
            t0.elapsed()
        );
        drop(slow);
    }

    #[test]
    fn lan_sync_restart_preserves_synced_progress() {
        let state = LanSyncState::default();
        let status = state
            .start_on_port(None, r#"{"version":1,"done":[0]}"#.to_string(), json!({}), 0)
            .unwrap();
        assert_eq!(status.revision, Some(1));

        // Simulate a completed phone sync updating the active session
        {
            let (lock, _) = &*state.shared;
            let mut guard = lock.lock().unwrap();
            let sess = guard.session.as_mut().unwrap();
            sess.progress_raw = r#"{"version":1,"done":[0,1,2]}"#.to_string();
            sess.study_times = json!({ "2026-12-29": 600 });
            sess.revision = 2;
            sess.synced_count = 1;
        }

        // Calling start_on_port again with stale desktop state must NOT clobber synced phone data
        let next = state
            .start_on_port(None, r#"{"version":1,"done":[0]}"#.to_string(), json!({}), 0)
            .unwrap();
        assert_eq!(next.revision, Some(2));
        assert_eq!(next.synced_count, Some(1));
        let snap = next.snapshot.expect("must include synced snapshot");
        assert_eq!(snap.progress_raw, r#"{"version":1,"done":[0,1,2]}"#);

        state.stop();
    }

    #[test]
    fn lan_sync_start_and_stop_run_cleanly_off_main_thread() {
        let state = LanSyncState::default();
        let state_start = state.clone();
        let started = thread::spawn(move || {
            state_start.start_on_port(None, r#"{"version":1}"#.to_string(), json!({}), 0)
        })
        .join()
        .expect("worker thread must not panic")
        .expect("start_on_port must succeed");
        assert!(started.active);

        let state_stop = state.clone();
        let stopped = thread::spawn(move || state_stop.stop())
            .join()
            .expect("stop worker thread must not panic");
        assert!(!stopped.active);
        assert!(!state.status(None).active);
    }
}
