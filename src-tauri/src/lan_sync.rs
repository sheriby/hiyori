use local_ip_address::list_afinet_netifas;
use rand::Rng;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::Read;
use std::net::IpAddr;
use std::sync::mpsc::{sync_channel, SyncSender};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};
use tiny_http::{Header, Method, Response, Server, StatusCode};

const DEFAULT_LAN_PORT: u16 = 5287;
const MAX_BODY_BYTES: usize = 4 * 1024 * 1024;
const IDLE_TIMEOUT: Duration = Duration::from_secs(15 * 60);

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
    pin: String,
    port: u16,
    progress_raw: String,
    study_times: Value,
    revision: u64,
    synced_at: Option<u64>,
    synced_count: u64,
    last_activity: Instant,
}

struct Inner {
    session: Option<Session>,
    server: Option<Arc<Server>>,
    next_req_id: u64,
    pending_merges: HashMap<u64, SyncSender<LanMergeResponse>>,
    worker: Option<JoinHandle<()>>,
    watchdog: Option<JoinHandle<()>>,
}

#[derive(Clone)]
pub struct LanSyncState {
    inner: Arc<Mutex<Inner>>,
}

impl Default for LanSyncState {
    fn default() -> Self {
        Self {
            inner: Arc::new(Mutex::new(Inner {
                session: None,
                server: None,
                next_req_id: 1,
                pending_merges: HashMap::new(),
                worker: None,
                watchdog: None,
            })),
        }
    }
}

fn lan_addresses() -> Vec<String> {
    let mut ips = Vec::new();
    if let Ok(list) = list_afinet_netifas() {
        for (_name, addr) in list {
            if let IpAddr::V4(v4) = addr {
                if !v4.is_loopback() && !v4.is_unspecified() {
                    let s = v4.to_string();
                    if !ips.contains(&s) {
                        ips.push(s);
                    }
                }
            }
        }
    }
    ips
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn header(name: &str, value: &str) -> Header {
    Header::from_bytes(name.as_bytes(), value.as_bytes()).expect("valid HTTP header")
}

fn json_response(status: u16, body: &Value) -> Response<std::io::Cursor<Vec<u8>>> {
    let bytes = serde_json::to_vec(body).unwrap_or_else(|_| b"{}".to_vec());
    Response::from_data(bytes)
        .with_status_code(StatusCode(status))
        .with_header(header("Content-Type", "application/json; charset=utf-8"))
        .with_header(header("Access-Control-Allow-Origin", "*"))
        .with_header(header("Access-Control-Allow-Methods", "POST, OPTIONS"))
        .with_header(header("Access-Control-Allow-Headers", "Content-Type"))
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

impl LanSyncState {
    pub fn status(&self, since: Option<u64>) -> LanSyncStatus {
        let Ok(mut guard) = self.inner.lock() else {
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
        guard.server = None;
        LanSyncStatus::inactive()
    }

    pub fn respond_merge(&self, resp: LanMergeResponse) {
        if let Ok(mut guard) = self.inner.lock() {
            if let Some(sender) = guard.pending_merges.remove(&resp.req_id) {
                let _ = sender.send(resp);
            }
        }
    }

    pub fn stop(&self) -> LanSyncStatus {
        let (server, worker, pending) = {
            let Ok(mut guard) = self.inner.lock() else {
                return LanSyncStatus::inactive();
            };
            guard.session = None;
            guard.watchdog = None;
            let server = guard.server.take();
            let worker = guard.worker.take();
            let pending: Vec<_> = guard.pending_merges.drain().collect();
            (server, worker, pending)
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
        if let Some(s) = server {
            s.unblock();
        }
        if let Some(w) = worker {
            let _ = w.join();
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
        if progress_raw.trim().is_empty() {
            return Err("当前学习进度格式无效，无法开启同步".to_string());
        }
        let clean_times = if study_times.is_object() {
            study_times
        } else {
            json!({})
        };

        {
            let mut guard = self.inner.lock().map_err(|_| "同步锁异常".to_string())?;
            if let Some(session) = guard.session.as_mut() {
                session.progress_raw = progress_raw;
                session.study_times = clean_times;
                session.last_activity = Instant::now();
                return Ok(status_from_session(session, None));
            }
        }

        let bind_addr = format!("0.0.0.0:{}", port);
        let server = match Server::http(&bind_addr) {
            Ok(s) => Arc::new(s),
            Err(e) => {
                let raw = e.to_string();
                if raw.contains("Address already in use")
                    || raw.contains("in use")
                    || raw.contains("Only one usage")
                    || raw.contains("48")
                    || raw.contains("98")
                    || raw.contains("10048")
                {
                    return Err(format!(
                        "端口 {} 已被占用，请先关闭离线音频共享窗口后再试",
                        port
                    ));
                }
                return Err(format!("无法启动局域网同步服务: {}", raw));
            }
        };
        let bound_port = server
            .server_addr()
            .to_ip()
            .map(|a| a.port())
            .unwrap_or(port);

        let pin = format!("{:08}", rand::thread_rng().gen_range(10_000_000u32..100_000_000u32));
        let expected_path = format!("/{}/api/sync", pin);

        let session = Session {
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

        let inner_worker = Arc::clone(&self.inner);
        let server_worker = Arc::clone(&server);
        let handle = thread::spawn(move || {
            for mut request in server_worker.incoming_requests() {
                let path = request.url().split('?').next().unwrap_or("");
                if path != expected_path {
                    let resp = Response::empty(StatusCode(404))
                        .with_header(header("Access-Control-Allow-Origin", "*"))
                        .with_header(header("Access-Control-Allow-Methods", "POST, OPTIONS"))
                        .with_header(header("Access-Control-Allow-Headers", "Content-Type"));
                    let _ = request.respond(resp);
                    continue;
                }
                match *request.method() {
                    Method::Options => {
                        let resp = Response::empty(StatusCode(204))
                            .with_header(header("Access-Control-Allow-Origin", "*"))
                            .with_header(header("Access-Control-Allow-Methods", "POST, OPTIONS"))
                            .with_header(header("Access-Control-Allow-Headers", "Content-Type"));
                        let _ = request.respond(resp);
                    }
                    Method::Post => {
                        let mut body_bytes = Vec::new();
                        let read_res = request
                            .as_reader()
                            .take((MAX_BODY_BYTES + 1) as u64)
                            .read_to_end(&mut body_bytes);
                        if read_res.is_err() || body_bytes.len() > MAX_BODY_BYTES {
                            let _ = request.respond(json_response(
                                413,
                                &json!({ "error": "请求体积过大" }),
                            ));
                            continue;
                        }
                        let parsed: Value = match serde_json::from_slice(&body_bytes) {
                            Ok(v) => v,
                            Err(_) => {
                                let _ = request.respond(json_response(
                                    400,
                                    &json!({ "error": "无效的 JSON 数据" }),
                                ));
                                continue;
                            }
                        };
                        let Some(incoming_raw) = parsed
                            .get("progressRaw")
                            .and_then(|v| v.as_str())
                            .map(|s| s.to_string())
                        else {
                            let _ = request.respond(json_response(
                                400,
                                &json!({ "error": "进度数据校验失败" }),
                            ));
                            continue;
                        };
                        let incoming_times = parsed
                            .get("studyTimes")
                            .cloned()
                            .filter(|v| v.is_object())
                            .unwrap_or_else(|| json!({}));

                        let Some(app_handle) = app.as_ref() else {
                            let _ = request.respond(json_response(
                                500,
                                &json!({ "error": "桌面合并桥接不可用" }),
                            ));
                            continue;
                        };

                        let (req_id, rx, event_payload) = {
                            let Ok(mut guard) = inner_worker.lock() else {
                                let _ = request.respond(json_response(
                                    500,
                                    &json!({ "error": "同步服务异常" }),
                                ));
                                continue;
                            };
                            let (current_progress_raw, current_study_times) = {
                                let Some(sess) = guard.session.as_mut() else {
                                    let _ = request.respond(Response::empty(StatusCode(404)));
                                    continue;
                                };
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

                        if app_handle.emit("hiyori:lan-sync-merge", event_payload).is_err() {
                            if let Ok(mut guard) = inner_worker.lock() {
                                guard.pending_merges.remove(&req_id);
                            }
                            let _ = request.respond(json_response(
                                500,
                                &json!({ "error": "无法通知桌面端合并进度" }),
                            ));
                            continue;
                        }

                        match rx.recv_timeout(Duration::from_secs(15)) {
                            Ok(merge_resp) if merge_resp.ok => {
                                let Some(merged_raw) = merge_resp.progress_raw else {
                                    let _ = request.respond(json_response(
                                        400,
                                        &json!({ "error": "进度数据校验失败" }),
                                    ));
                                    continue;
                                };
                                let merged_times = merge_resp
                                    .study_times
                                    .filter(|v| v.is_object())
                                    .unwrap_or_else(|| json!({}));
                                let (rev, synced_at) = {
                                    let Ok(mut guard) = inner_worker.lock() else {
                                        let _ = request.respond(json_response(
                                            500,
                                            &json!({ "error": "同步服务异常" }),
                                        ));
                                        continue;
                                    };
                                    let Some(sess) = guard.session.as_mut() else {
                                        let _ = request.respond(Response::empty(StatusCode(404)));
                                        continue;
                                    };
                                    let ts = now_millis();
                                    sess.progress_raw = merged_raw.clone();
                                    sess.study_times = merged_times.clone();
                                    sess.revision += 1;
                                    sess.synced_at = Some(ts);
                                    sess.synced_count += 1;
                                    sess.last_activity = Instant::now();
                                    (sess.revision, ts)
                                };
                                let _ = request.respond(json_response(
                                    200,
                                    &json!({
                                        "progressRaw": merged_raw,
                                        "studyTimes": merged_times,
                                        "revision": rev,
                                        "syncedAt": synced_at,
                                    }),
                                ));
                            }
                            Ok(merge_resp) => {
                                let _ = request.respond(json_response(
                                    400,
                                    &json!({
                                        "error": merge_resp.error.unwrap_or_else(|| "进度数据校验失败".to_string())
                                    }),
                                ));
                            }
                            Err(_) => {
                                if let Ok(mut guard) = inner_worker.lock() {
                                    guard.pending_merges.remove(&req_id);
                                }
                                let _ = request.respond(json_response(
                                    504,
                                    &json!({ "error": "桌面端合并超时，请重试" }),
                                ));
                            }
                        }
                    }
                    _ => {
                        let resp = json_response(405, &json!({}));
                        let _ = request.respond(resp);
                    }
                }
            }
        });

        let state_watchdog = self.clone();
        let watchdog = thread::spawn(move || loop {
            thread::sleep(Duration::from_secs(30));
            let should_stop = match state_watchdog.inner.lock() {
                Ok(guard) => match guard.session.as_ref() {
                    Some(sess) => sess.last_activity.elapsed() > IDLE_TIMEOUT,
                    None => break,
                },
                Err(_) => break,
            };
            if should_stop {
                state_watchdog.stop();
                break;
            }
        });

        {
            let mut guard = self.inner.lock().map_err(|_| "同步锁异常".to_string())?;
            guard.session = Some(session);
            guard.server = Some(server);
            guard.worker = Some(handle);
            guard.watchdog = Some(watchdog);
        }

        Ok(initial_status)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::net::TcpStream;

    #[test]
    fn lan_sync_lifecycle_and_pin_guard() {
        let state = LanSyncState::default();
        let status = state
            .start_on_port(None, "demo-raw-progress".to_string(), json!({}), 0)
            .expect("should start on ephemeral port");
        assert!(status.active);
        let pin = status.pin.clone().expect("pin must exist");
        let port = status.port.expect("port must exist");
        assert_eq!(pin.len(), 8);
        assert!(pin.bytes().all(|b| b.is_ascii_digit()));

        // Wrong PIN should return 404
        let mut stream = TcpStream::connect(format!("127.0.0.1:{}", port)).unwrap();
        stream
            .write_all(
                format!(
                    "POST /00000000/api/sync HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\nContent-Length: 2\r\n\r\n{{}}",
                    port
                )
                .as_bytes(),
            )
            .unwrap();
        let mut resp = String::new();
        stream.read_to_string(&mut resp).unwrap();
        assert!(resp.starts_with("HTTP/1.1 404") || resp.starts_with("HTTP/1.0 404"));

        let stopped = state.stop();
        assert!(!stopped.active);
        assert!(!state.status(None).active);
    }
}
