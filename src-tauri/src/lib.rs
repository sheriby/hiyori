mod audio;
mod lan_sync;
mod lexicon;
mod webdav;

use audio::AudioServer;
use lan_sync::{LanMergeResponse, LanSyncState, LanSyncStatus};
use lexicon::LexiconState;
use webdav::{execute_webdav_request, WebDavRequest, WebDavResponse};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::fs;
use std::net::Ipv6Addr;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{
    AppHandle, Manager, PhysicalPosition, PhysicalSize, RunEvent, State, WebviewWindow,
    WindowEvent,
};

#[cfg(target_os = "macos")]
use tauri::{
    menu::{AboutMetadataBuilder, Menu, MenuItem, PredefinedMenuItem, Submenu},
    Emitter,
};

const MAX_EXPORT_BYTES: usize = 4 * 1024 * 1024;
const MAX_EXTERNAL_URL_BYTES: usize = 2048;
const MIN_WINDOW_WIDTH: u32 = 980;
const MIN_WINDOW_HEIGHT: u32 = 640;
const MAX_WINDOW_WIDTH: u32 = 7680;
const MAX_WINDOW_HEIGHT: u32 = 4320;
const MAX_WINDOW_STATE_BYTES: u64 = 16 * 1024;
const WINDOW_SAVE_DEBOUNCE: Duration = Duration::from_millis(400);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopConfig {
    audio_base_url: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportFileResult {
    saved: bool,
    path: String,
    filename: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
struct WindowState {
    width: u32,
    height: u32,
    x: i32,
    y: i32,
    maximized: bool,
}

impl WindowState {
    fn has_valid_size(&self) -> bool {
        (MIN_WINDOW_WIDTH..=MAX_WINDOW_WIDTH).contains(&self.width)
            && (MIN_WINDOW_HEIGHT..=MAX_WINDOW_HEIGHT).contains(&self.height)
    }

    /// Find a monitor visible work area `(x, y, width, height)` that keeps both
    /// the window's center and draggable titlebar strip safely on screen.
    fn find_matching_monitor(
        &self,
        monitors: &[(i32, i32, u32, u32)],
    ) -> Option<(i32, i32, u32, u32)> {
        if !self.has_valid_size() {
            return None;
        }
        let win_x = i64::from(self.x);
        let win_y = i64::from(self.y);
        let win_w = i64::from(self.width);
        let win_h = i64::from(self.height);
        let win_right = win_x + win_w;
        let win_bottom = win_y + win_h;
        let center_x = win_x + win_w / 2;
        let center_y = win_y + win_h / 2;

        monitors.iter().copied().find(|&(mx, my, mw, mh)| {
            if mw == 0 || mh == 0 {
                return false;
            }
            let mon_x = i64::from(mx);
            let mon_y = i64::from(my);
            let mon_right = mon_x + i64::from(mw);
            let mon_bottom = mon_y + i64::from(mh);

            let overlap_w = win_right.min(mon_right) - win_x.max(mon_x);
            let overlap_h = win_bottom.min(mon_bottom) - win_y.max(mon_y);
            let titlebar_y_ok = win_y >= mon_y - 24 && win_y <= mon_bottom - 64;
            let center_in_mon = center_x >= mon_x
                && center_x < mon_right
                && center_y >= mon_y
                && center_y < mon_bottom;

            titlebar_y_ok && center_in_mon && overlap_w >= 200 && overlap_h >= 160
        })
    }

    #[cfg(test)]
    fn fits_in_bounds(&self, monitors: &[(i32, i32, u32, u32)]) -> bool {
        self.find_matching_monitor(monitors).is_some()
    }
}

fn window_state_file(app_data_dir: Option<&Path>) -> Option<PathBuf> {
    app_data_dir.map(|d| d.join("window-state.json"))
}

fn load_window_state(path: &Path) -> Option<WindowState> {
    let meta = fs::metadata(path).ok()?;
    if meta.len() == 0 || meta.len() > MAX_WINDOW_STATE_BYTES {
        return None;
    }
    let raw = fs::read_to_string(path).ok()?;
    let state = serde_json::from_str::<WindowState>(&raw).ok()?;
    if !state.has_valid_size() {
        return None;
    }
    Some(state)
}

fn write_window_state_to_path(state: &WindowState, path: &Path) -> std::io::Result<()> {
    if !state.has_valid_size() {
        return Ok(());
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let bytes = serde_json::to_vec(state)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, bytes)?;
    if fs::rename(&tmp, path).is_err() {
        let _ = fs::remove_file(path);
        if let Err(err) = fs::rename(&tmp, path) {
            let _ = fs::remove_file(&tmp);
            return Err(err);
        }
    }
    Ok(())
}

struct PendingWindowSave {
    state: WindowState,
    deadline: Instant,
}

struct DebouncerInner {
    pending: Option<PendingWindowSave>,
    last_written: Option<WindowState>,
    shutdown: bool,
}

#[derive(Clone)]
struct WindowStateDebouncer {
    path: PathBuf,
    debounce: Duration,
    shared: Arc<(Mutex<DebouncerInner>, Condvar)>,
    write_lock: Arc<Mutex<()>>,
}

impl WindowStateDebouncer {
    fn new(path: PathBuf, debounce: Duration) -> Self {
        let shared = Arc::new((
            Mutex::new(DebouncerInner {
                pending: None,
                last_written: None,
                shutdown: false,
            }),
            Condvar::new(),
        ));
        let write_lock = Arc::new(Mutex::new(()));
        let worker_shared = Arc::clone(&shared);
        let worker_write = Arc::clone(&write_lock);
        let worker_path = path.clone();

        let _ = thread::Builder::new()
            .name("hiyori-winstate-saver".to_string())
            .spawn(move || {
                let (lock, cvar) = &*worker_shared;
                loop {
                    let mut guard = match lock.lock() {
                        Ok(g) => g,
                        Err(poisoned) => poisoned.into_inner(),
                    };
                    let due = loop {
                        if let Some(pending) = guard.pending.as_ref() {
                            let now = Instant::now();
                            if now >= pending.deadline || guard.shutdown {
                                break true;
                            }
                            let wait = pending.deadline.saturating_duration_since(now);
                            let (g, _) = match cvar.wait_timeout(guard, wait) {
                                Ok(r) => r,
                                Err(poisoned) => poisoned.into_inner(),
                            };
                            guard = g;
                        } else if guard.shutdown {
                            return;
                        } else {
                            guard = match cvar.wait(guard) {
                                Ok(g) => g,
                                Err(poisoned) => poisoned.into_inner(),
                            };
                        }
                    };
                    drop(guard);
                    if due {
                        Self::commit_due(&worker_shared, &worker_write, &worker_path);
                    }
                }
            });

        Self {
            path,
            debounce,
            shared,
            write_lock,
        }
    }

    fn commit_due(
        shared: &Arc<(Mutex<DebouncerInner>, Condvar)>,
        write_lock: &Arc<Mutex<()>>,
        path: &Path,
    ) {
        let _write_guard = match write_lock.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        let (lock, _) = &**shared;
        let to_write = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(poisoned) => poisoned.into_inner(),
            };
            let ready = guard
                .pending
                .as_ref()
                .is_some_and(|p| Instant::now() >= p.deadline || guard.shutdown);
            if !ready {
                return;
            }
            let state = guard.pending.take().map(|p| p.state);
            match state {
                Some(s) if guard.last_written.as_ref() != Some(&s) => {
                    guard.last_written = Some(s.clone());
                    Some(s)
                }
                _ => None,
            }
        };
        if let Some(state) = to_write {
            let _ = write_window_state_to_path(&state, path);
        }
    }

    fn schedule(&self, state: WindowState) {
        if !state.has_valid_size() {
            return;
        }
        let (lock, cvar) = &*self.shared;
        let mut guard = match lock.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        if guard.shutdown {
            return;
        }
        if guard.pending.is_none() && guard.last_written.as_ref() == Some(&state) {
            return;
        }
        guard.pending = Some(PendingWindowSave {
            state,
            deadline: Instant::now() + self.debounce,
        });
        cvar.notify_one();
    }

    /// If a debounced resize/move state is pending, accelerate its deadline to now
    /// so the background saver persists it promptly without blocking the UI thread.
    fn flush_pending_async(&self) {
        let (lock, cvar) = &*self.shared;
        let mut guard = match lock.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        if guard.shutdown {
            return;
        }
        if let Some(pending) = guard.pending.as_mut() {
            pending.deadline = Instant::now();
            cvar.notify_one();
        }
    }

    fn flush_now(&self, state_override: Option<WindowState>) {
        let _write_guard = match self.write_lock.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        let (lock, _) = &*self.shared;
        let to_write = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(poisoned) => poisoned.into_inner(),
            };
            let pending_state = guard.pending.take().map(|p| p.state);
            let candidate = state_override
                .filter(|s| s.has_valid_size())
                .or(pending_state);
            match candidate {
                Some(s) if guard.last_written.as_ref() != Some(&s) => {
                    guard.last_written = Some(s.clone());
                    Some(s)
                }
                _ => None,
            }
        };
        if let Some(state) = to_write {
            let _ = write_window_state_to_path(&state, &self.path);
        }
    }

    fn shutdown(&self) {
        {
            let (lock, cvar) = &*self.shared;
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(poisoned) => poisoned.into_inner(),
            };
            guard.shutdown = true;
            cvar.notify_all();
        }
        self.flush_now(None);
    }
}

fn capture_window_state(window: &WebviewWindow) -> Option<WindowState> {
    if window.is_minimized().unwrap_or(false) || window.is_fullscreen().unwrap_or(false) {
        return None;
    }
    let maximized = window.is_maximized().unwrap_or(false);
    let size = window.inner_size().ok()?;
    let pos = window.outer_position().ok()?;
    let state = WindowState {
        width: size.width,
        height: size.height,
        x: pos.x,
        y: pos.y,
        maximized,
    };
    if !state.has_valid_size() {
        return None;
    }
    Some(state)
}

fn restore_window_state(window: &WebviewWindow, path: &Path) {
    let Some(state) = load_window_state(path) else {
        return;
    };
    let monitors: Vec<(i32, i32, u32, u32)> = window
        .available_monitors()
        .unwrap_or_default()
        .into_iter()
        .map(|m| {
            let area = m.work_area();
            (
                area.position.x,
                area.position.y,
                area.size.width,
                area.size.height,
            )
        })
        .collect();
    let Some((_, my, mw, mh)) = state.find_matching_monitor(&monitors) else {
        return;
    };
    let target_w = if mw >= MIN_WINDOW_WIDTH {
        state.width.clamp(MIN_WINDOW_WIDTH, mw)
    } else {
        state.width.max(MIN_WINDOW_WIDTH)
    };
    let target_h = if mh >= MIN_WINDOW_HEIGHT {
        state.height.clamp(MIN_WINDOW_HEIGHT, mh)
    } else {
        state.height.max(MIN_WINDOW_HEIGHT)
    };
    let target_y = if state.maximized {
        state.y
    } else {
        state.y.max(my)
    };
    let _ = window.set_size(PhysicalSize::new(target_w, target_h));
    let _ = window.set_position(PhysicalPosition::new(state.x, target_y));
    if state.maximized {
        let _ = window.maximize();
    }
}

#[cfg(any(target_os = "macos", test))]
fn menu_id_to_action(id: &str) -> Option<&'static str> {
    match id {
        "menu-lookup" => Some("lookup"),
        "menu-dojo" => Some("dojo"),
        "menu-kana-lab" => Some("kana-lab"),
        "menu-backup" => Some("backup"),
        "menu-keys" => Some("keys"),
        "menu-toggle-ruby" => Some("toggle-ruby"),
        _ => None,
    }
}

const ALLOWED_EXPORT_EXTS: &[&str] = &[".json", ".tsv", ".md"];

fn sanitize_export_filename(raw: &str) -> String {
    let base = Path::new(raw)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("");
    let cleaned: String = base
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
        .collect();
    let trimmed = cleaned.trim_start_matches('.');
    if trimmed.is_empty() || trimmed.len() > 96 {
        return "hiyori-progress.json".to_string();
    }
    if ALLOWED_EXPORT_EXTS
        .iter()
        .any(|ext| trimmed.ends_with(ext))
    {
        trimmed.to_string()
    } else {
        format!("{}.json", trimmed)
    }
}

fn split_export_stem_ext(filename: &str) -> (&str, &str) {
    for &ext in ALLOWED_EXPORT_EXTS {
        if let Some(stem) = filename.strip_suffix(ext) {
            if !stem.is_empty() {
                return (stem, ext);
            }
        }
    }
    (filename, ".json")
}

fn unique_export_path(dir: &Path, filename: &str) -> PathBuf {
    let candidate = dir.join(filename);
    if !candidate.exists() {
        return candidate;
    }
    let (stem, ext) = split_export_stem_ext(filename);
    for idx in 1..=999u32 {
        let next = dir.join(format!("{}-{}{}", stem, idx, ext));
        if !next.exists() {
            return next;
        }
    }
    dir.join(format!("{}-{}{}", stem, std::process::id(), ext))
}

static EXPORT_TMP_SEQ: AtomicU64 = AtomicU64::new(1);

fn export_temp_path(target: &Path) -> PathBuf {
    let seq = EXPORT_TMP_SEQ.fetch_add(1, Ordering::Relaxed);
    let mut tmp_os = target.as_os_str().to_os_string();
    tmp_os.push(format!(".{}-{}.tmp", std::process::id(), seq));
    PathBuf::from(tmp_os)
}

fn is_forbidden_url_char(c: char) -> bool {
    c.is_control()
        || c.is_whitespace()
        || matches!(
            c,
            '"' | '\''
                | '`'
                | '<'
                | '>'
                | '\\'
                | '|'
                | ';'
                | '^'
                | '{'
                | '}'
                | '\u{061C}'
                | '\u{200B}'..='\u{200F}'
                | '\u{202A}'..='\u{202E}'
                | '\u{2060}'..='\u{206F}'
                | '\u{FEFF}'
        )
}

fn validate_external_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > MAX_EXTERNAL_URL_BYTES {
        return Err("外部链接长度无效".to_string());
    }
    if trimmed.chars().any(is_forbidden_url_char) {
        return Err("外部链接包含非法字符".to_string());
    }

    let (scheme, rest) = if let Some(r) = trimmed.strip_prefix("https://") {
        ("https://", r)
    } else if let Some(r) = trimmed.strip_prefix("http://") {
        ("http://", r)
    } else if trimmed.len() >= 8 && trimmed[..8].eq_ignore_ascii_case("https://") {
        ("https://", &trimmed[8..])
    } else if trimmed.len() >= 7 && trimmed[..7].eq_ignore_ascii_case("http://") {
        ("http://", &trimmed[7..])
    } else {
        return Err("仅允许打开 http:// 或 https:// 外部链接".to_string());
    };

    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    if authority.is_empty() || authority.contains('@') {
        return Err("外部链接主机无效".to_string());
    }

    let (host, port_opt, is_ipv6_literal) = if let Some(after_open) = authority.strip_prefix('[') {
        let Some((ipv6, tail)) = after_open.split_once(']') else {
            return Err("外部链接 IPv6 主机格式无效".to_string());
        };
        let port = if tail.is_empty() {
            None
        } else if let Some(p) = tail.strip_prefix(':') {
            Some(p)
        } else {
            return Err("外部链接端口格式无效".to_string());
        };
        (ipv6, port, true)
    } else if let Some((h, p)) = authority.rsplit_once(':') {
        (h, Some(p), false)
    } else {
        (authority, None, false)
    };

    if is_ipv6_literal {
        let Ok(v6) = host.parse::<Ipv6Addr>() else {
            return Err("外部链接 IPv6 主机不合法".to_string());
        };
        if v6.is_unspecified() {
            return Err("外部链接 IPv6 主机不合法".to_string());
        }
    } else if host.is_empty()
        || host == "0.0.0.0"
        || host.starts_with('.')
        || host.ends_with('.')
        || host.starts_with('-')
        || host.ends_with('-')
        || host.contains("..")
        || !host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-'))
    {
        return Err("外部链接主机名不合法".to_string());
    }

    if let Some(port_s) = port_opt {
        let port: u16 = port_s
            .parse()
            .map_err(|_| "外部链接端口不合法".to_string())?;
        if port == 0 {
            return Err("外部链接端口不合法".to_string());
        }
    }

    Ok(format!("{}{}", scheme, rest))
}

fn launch_system_browser(url: &str) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = Command::new("open");
        c.arg(url);
        c
    };

    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = Command::new("rundll32");
        c.args(["url.dll,FileProtocolHandler", url]);
        c
    };

    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    let mut cmd = {
        let mut c = Command::new("xdg-open");
        c.arg(url);
        c
    };

    let mut child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("无法调用系统浏览器打开链接: {}", e))?;

    // Reap child process in a lightweight background thread to prevent zombies without blocking IPC.
    let _ = thread::Builder::new()
        .name("hiyori-browser-reaper".to_string())
        .spawn(move || {
            let _ = child.wait();
        });

    Ok(())
}

#[tauri::command]
async fn open_external_url(url: String) -> Result<(), String> {
    let safe_url = validate_external_url(&url)?;
    tauri::async_runtime::spawn_blocking(move || launch_system_browser(&safe_url))
        .await
        .map_err(|e| format!("打开外部链接线程异常: {}", e))?
}

#[tauri::command]
fn get_desktop_config(audio: State<'_, AudioServer>) -> DesktopConfig {
    DesktopConfig {
        audio_base_url: audio.base_url().to_string(),
    }
}

#[tauri::command]
async fn lexicon_read(
    state: State<'_, LexiconState>,
    requests: Vec<Vec<Value>>,
) -> Result<Vec<Vec<Map<String, Value>>>, String> {
    let lexicon = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || lexicon.query_batch(requests))
        .await
        .map_err(|e| format!("词典线程异常: {}", e))?
}

#[tauri::command]
async fn lan_sync_status(
    sync: State<'_, LanSyncState>,
    since: Option<u64>,
) -> Result<LanSyncStatus, String> {
    let state = sync.inner().clone();
    tauri::async_runtime::spawn_blocking(move || state.status(since))
        .await
        .map_err(|e| format!("局域网同步状态线程异常: {}", e))
}

#[tauri::command]
async fn lan_sync_start(
    app: AppHandle,
    sync: State<'_, LanSyncState>,
    progress_raw: String,
    study_times: Value,
) -> Result<LanSyncStatus, String> {
    let state = sync.inner().clone();
    tauri::async_runtime::spawn_blocking(move || state.start(Some(app), progress_raw, study_times))
        .await
        .map_err(|e| format!("局域网同步启动线程异常: {}", e))?
}

#[tauri::command]
async fn lan_sync_stop(sync: State<'_, LanSyncState>) -> Result<LanSyncStatus, String> {
    let state = sync.inner().clone();
    tauri::async_runtime::spawn_blocking(move || state.stop())
        .await
        .map_err(|e| format!("局域网同步关闭线程异常: {}", e))
}

#[tauri::command]
fn lan_sync_merge_response(sync: State<'_, LanSyncState>, response: LanMergeResponse) {
    sync.respond_merge(response);
}

#[tauri::command]
async fn webdav_request(req: WebDavRequest) -> Result<WebDavResponse, String> {
    execute_webdav_request(req).await
}

#[tauri::command]
fn export_progress_file(
    app: AppHandle,
    filename: String,
    content: String,
) -> Result<ExportFileResult, String> {
    if content.is_empty() || content.len() > MAX_EXPORT_BYTES {
        return Err("导出内容无效或超出 4 MB 上限".to_string());
    }
    let safe_name = sanitize_export_filename(&filename);
    let target_dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().document_dir())
        .or_else(|_| app.path().app_data_dir())
        .map_err(|e| format!("无法定位下载目录: {}", e))?;
    fs::create_dir_all(&target_dir).map_err(|e| format!("无法创建导出目录: {}", e))?;

    let target = unique_export_path(&target_dir, &safe_name);
    let final_name = target
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(&safe_name)
        .to_string();
    let tmp = export_temp_path(&target);
    fs::write(&tmp, content.as_bytes()).map_err(|e| format!("写入导出文件失败: {}", e))?;
    if let Err(e) = fs::rename(&tmp, &target) {
        let _ = fs::remove_file(&tmp);
        return Err(format!("保存导出文件失败: {}", e));
    }

    Ok(ExportFileResult {
        saved: true,
        path: target.to_string_lossy().into_owned(),
        filename: final_name,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let quitting = Arc::new(AtomicBool::new(false));
    let quitting_setup = Arc::clone(&quitting);

    let builder = tauri::Builder::default()
        .setup(move |app| {
            #[cfg(target_os = "macos")]
            {
                let handle = app.handle();
                let about = AboutMetadataBuilder::new()
                    .name(Some("Hiyori"))
                    .version(Some(env!("CARGO_PKG_VERSION")))
                    .copyright(Some("Copyright © Hiyori Contributors"))
                    .build();
                let app_menu = Submenu::with_items(
                    handle,
                    "Hiyori",
                    true,
                    &[
                        &PredefinedMenuItem::about(handle, Some("关于 Hiyori"), Some(about))?,
                        &PredefinedMenuItem::separator(handle)?,
                        &PredefinedMenuItem::hide(handle, None)?,
                        &PredefinedMenuItem::hide_others(handle, None)?,
                        &PredefinedMenuItem::show_all(handle, None)?,
                        &PredefinedMenuItem::separator(handle)?,
                        &PredefinedMenuItem::quit(handle, None)?,
                    ],
                )?;
                let edit_menu = Submenu::with_items(
                    handle,
                    "编辑",
                    true,
                    &[
                        &PredefinedMenuItem::undo(handle, None)?,
                        &PredefinedMenuItem::redo(handle, None)?,
                        &PredefinedMenuItem::separator(handle)?,
                        &PredefinedMenuItem::cut(handle, None)?,
                        &PredefinedMenuItem::copy(handle, None)?,
                        &PredefinedMenuItem::paste(handle, None)?,
                        &PredefinedMenuItem::select_all(handle, None)?,
                    ],
                )?;
                let toggle_ruby_item = MenuItem::with_id(
                    handle,
                    "menu-toggle-ruby",
                    "切换假名注音",
                    true,
                    Some("CmdOrCtrl+Shift+R"),
                )?;
                let view_menu =
                    Submenu::with_items(handle, "显示", true, &[&toggle_ruby_item])?;

                let lookup_item = MenuItem::with_id(
                    handle,
                    "menu-lookup",
                    "快速查词",
                    true,
                    Some("CmdOrCtrl+K"),
                )?;
                let dojo_item = MenuItem::with_id(
                    handle,
                    "menu-dojo",
                    "活用特训台",
                    true,
                    None::<&str>,
                )?;
                let kana_lab_item = MenuItem::with_id(
                    handle,
                    "menu-kana-lab",
                    "五十音易混诊所",
                    true,
                    None::<&str>,
                )?;
                let backup_item = MenuItem::with_id(
                    handle,
                    "menu-backup",
                    "同步与备份…",
                    true,
                    Some("CmdOrCtrl+Shift+B"),
                )?;
                let keys_item = MenuItem::with_id(
                    handle,
                    "menu-keys",
                    "键盘快捷键",
                    true,
                    Some("CmdOrCtrl+/"),
                )?;
                let study_menu = Submenu::with_items(
                    handle,
                    "学习",
                    true,
                    &[
                        &lookup_item,
                        &PredefinedMenuItem::separator(handle)?,
                        &dojo_item,
                        &kana_lab_item,
                        &PredefinedMenuItem::separator(handle)?,
                        &backup_item,
                        &keys_item,
                    ],
                )?;
                let window_menu = Submenu::with_items(
                    handle,
                    "窗口",
                    true,
                    &[
                        &PredefinedMenuItem::minimize(handle, None)?,
                        &PredefinedMenuItem::maximize(handle, None)?,
                        &PredefinedMenuItem::fullscreen(handle, None)?,
                        &PredefinedMenuItem::separator(handle)?,
                        &PredefinedMenuItem::close_window(handle, None)?,
                    ],
                )?;
                let menu = Menu::with_items(
                    handle,
                    &[&app_menu, &edit_menu, &view_menu, &study_menu, &window_menu],
                )?;
                app.set_menu(menu)?;
                app.on_menu_event(|app_handle, event| {
                    if let Some(act) = menu_id_to_action(event.id().as_ref()) {
                        if let Some(w) = app_handle.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                        let _ = app_handle.emit("hiyori:menu-action", act);
                    }
                });
            }

            let resource_dir = app.path().resource_dir().ok();
            let app_data_dir = app.path().app_data_dir().ok();
            let lexicon_cache_dir = app_data_dir
                .as_ref()
                .map(|d| d.join("lexicon-cache"))
                .or_else(|| app.path().app_cache_dir().ok())
                .unwrap_or_else(|| std::env::temp_dir().join("hiyori-cache"));

            let state_debouncer = window_state_file(app_data_dir.as_deref())
                .map(|path| WindowStateDebouncer::new(path, WINDOW_SAVE_DEBOUNCE));

            if let Some(main_win) = app.get_webview_window("main") {
                if let Some(ref debouncer) = state_debouncer {
                    restore_window_state(&main_win, &debouncer.path);
                }
                let win_handle = main_win.clone();
                let win_debouncer = state_debouncer.clone();
                let quitting_win = Arc::clone(&quitting_setup);
                main_win.on_window_event(move |event| match event {
                    WindowEvent::Resized(_) | WindowEvent::Moved(_) => {
                        if let Some(ref debouncer) = win_debouncer {
                            if let Some(state) = capture_window_state(&win_handle) {
                                debouncer.schedule(state);
                            }
                        }
                    }
                    WindowEvent::Focused(false) => {
                        if let Some(ref debouncer) = win_debouncer {
                            debouncer.flush_pending_async();
                        }
                    }
                    WindowEvent::CloseRequested { api, .. } => {
                        if let Some(ref debouncer) = win_debouncer {
                            debouncer.flush_now(capture_window_state(&win_handle));
                        }
                        #[cfg(target_os = "macos")]
                        {
                            if !quitting_win.load(Ordering::Acquire) {
                                api.prevent_close();
                                let _ = win_handle.hide();
                            }
                        }
                        #[cfg(not(target_os = "macos"))]
                        {
                            let _ = (api, &quitting_win);
                        }
                    }
                    _ => {}
                });
            }

            if let Some(debouncer) = state_debouncer {
                app.manage(debouncer);
            }

            let audio_server = AudioServer::start(resource_dir.clone(), app_data_dir)?;
            let lexicon_state = LexiconState::new(resource_dir, lexicon_cache_dir);
            let lan_sync_state = LanSyncState::default();

            app.manage(audio_server);
            app.manage(lexicon_state);
            app.manage(lan_sync_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_desktop_config,
            lexicon_read,
            lan_sync_status,
            lan_sync_start,
            lan_sync_stop,
            lan_sync_merge_response,
            webdav_request,
            export_progress_file,
            open_external_url,
        ]);

    let app = builder
        .build(tauri::generate_context!())
        .expect("error while building Hiyori desktop app");

    app.run(move |handle, event| match event {
        RunEvent::ExitRequested { .. } => {
            quitting.store(true, Ordering::Release);
        }
        #[cfg(target_os = "macos")]
        RunEvent::Reopen {
            has_visible_windows: false,
            ..
        } => {
            if let Some(win) = handle.get_webview_window("main") {
                let _ = win.show();
                let _ = win.set_focus();
            }
        }
        RunEvent::Exit => {
            quitting.store(true, Ordering::Release);
            if let Some(debouncer) = handle.try_state::<WindowStateDebouncer>() {
                debouncer.shutdown();
            }
            if let Some(sync) = handle.try_state::<LanSyncState>() {
                sync.stop();
            }
            if let Some(audio) = handle.try_state::<AudioServer>() {
                audio.stop();
            }
        }
        _ => {}
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_export_filename_blocks_traversal_and_normalizes() {
        assert_eq!(
            sanitize_export_filename("hiyori-progress-2026-12-29.json"),
            "hiyori-progress-2026-12-29.json"
        );
        assert_eq!(
            sanitize_export_filename("hiyori-saved-2026-12-30.tsv"),
            "hiyori-saved-2026-12-30.tsv"
        );
        assert_eq!(
            sanitize_export_filename("hiyori-saved-2026-12-30.md"),
            "hiyori-saved-2026-12-30.md"
        );
        assert_eq!(
            sanitize_export_filename("../../evil.tsv"),
            "evil.tsv"
        );
        assert_eq!(
            sanitize_export_filename("../../notes/review.md"),
            "review.md"
        );
        assert_eq!(
            sanitize_export_filename("../../etc/passwd"),
            "passwd.json"
        );
        assert_eq!(
            sanitize_export_filename("...hidden"),
            "hidden.json"
        );
        assert_eq!(
            sanitize_export_filename(".tsv"),
            "tsv.json"
        );
        // Dangerous or non-allowlisted suffixes must fall back to appending .json
        assert_eq!(sanitize_export_filename("payload.sh"), "payload.sh.json");
        assert_eq!(sanitize_export_filename("index.html"), "index.html.json");
        assert_eq!(sanitize_export_filename("dropper.exe"), "dropper.exe.json");
        assert_eq!(sanitize_export_filename("inject.js"), "inject.js.json");
        assert_eq!(sanitize_export_filename("UPPER.TSV"), "UPPER.TSV.json");
        assert_eq!(sanitize_export_filename(""), "hiyori-progress.json");
        assert_eq!(sanitize_export_filename("../../../"), "hiyori-progress.json");
        assert_eq!(
            sanitize_export_filename(&format!("{}.tsv", "a".repeat(96))),
            "hiyori-progress.json"
        );
    }

    #[test]
    fn unique_export_path_avoids_overwriting_existing() {
        let base =
            std::env::temp_dir().join(format!("hiyori-export-uniq-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).unwrap();

        let p0 = unique_export_path(&base, "hiyori-progress-2026-12-29.json");
        assert_eq!(
            p0.file_name().and_then(|s| s.to_str()),
            Some("hiyori-progress-2026-12-29.json")
        );
        fs::write(&p0, b"{}").unwrap();

        let p1 = unique_export_path(&base, "hiyori-progress-2026-12-29.json");
        assert_eq!(
            p1.file_name().and_then(|s| s.to_str()),
            Some("hiyori-progress-2026-12-29-1.json")
        );

        let t0 = unique_export_path(&base, "hiyori-saved-2026-12-30.tsv");
        assert_eq!(
            t0.file_name().and_then(|s| s.to_str()),
            Some("hiyori-saved-2026-12-30.tsv")
        );
        fs::write(&t0, b"word\tkana\n").unwrap();

        let t1 = unique_export_path(&base, "hiyori-saved-2026-12-30.tsv");
        assert_eq!(
            t1.file_name().and_then(|s| s.to_str()),
            Some("hiyori-saved-2026-12-30-1.tsv")
        );
        fs::write(&t1, b"word\tkana\n").unwrap();

        let t2 = unique_export_path(&base, "hiyori-saved-2026-12-30.tsv");
        assert_eq!(
            t2.file_name().and_then(|s| s.to_str()),
            Some("hiyori-saved-2026-12-30-2.tsv")
        );

        let m0 = unique_export_path(&base, "hiyori-saved-2026-12-30.md");
        assert_eq!(
            m0.file_name().and_then(|s| s.to_str()),
            Some("hiyori-saved-2026-12-30.md")
        );
        fs::write(&m0, b"# Saved\n").unwrap();

        let m1 = unique_export_path(&base, "hiyori-saved-2026-12-30.md");
        assert_eq!(
            m1.file_name().and_then(|s| s.to_str()),
            Some("hiyori-saved-2026-12-30-1.md")
        );

        // Atomic temp path preserves full stem+ext, stays in the same directory, and never collides
        let tmp_tsv_1 = export_temp_path(&t0);
        let tmp_tsv_2 = export_temp_path(&t0);
        assert_ne!(tmp_tsv_1, tmp_tsv_2);
        let pid_prefix = format!("hiyori-saved-2026-12-30.tsv.{}-", std::process::id());
        for tmp_tsv in [&tmp_tsv_1, &tmp_tsv_2] {
            assert_eq!(tmp_tsv.parent(), Some(base.as_path()));
            let tmp_name = tmp_tsv.file_name().and_then(|s| s.to_str()).unwrap();
            assert!(tmp_name.starts_with(&pid_prefix));
            assert!(tmp_name.ends_with(".tmp"));
        }

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn window_state_bounds_multi_monitor_unplug_and_limits() {
        let primary = (0, 25, 1920, 1015);
        let right_ext = (1920, 0, 2560, 1440);
        let left_ext = (-1920, 0, 1920, 1080);
        let dual_monitors = vec![primary, right_ext, left_ext];
        let laptop_only = vec![primary];

        let on_primary = WindowState {
            width: 1280,
            height: 820,
            x: 100,
            y: 80,
            maximized: false,
        };
        assert!(on_primary.fits_in_bounds(&laptop_only));

        // Window placed on right external monitor: valid when connected, rejected when unplugged
        let on_right_ext = WindowState {
            width: 1280,
            height: 820,
            x: 2200,
            y: 120,
            maximized: false,
        };
        assert!(on_right_ext.fits_in_bounds(&dual_monitors));
        assert!(!on_right_ext.fits_in_bounds(&laptop_only));

        // Window placed on left external monitor (negative coordinates): valid when connected, rejected when unplugged
        let on_left_ext = WindowState {
            width: 1280,
            height: 800,
            x: -1600,
            y: 100,
            maximized: false,
        };
        assert!(on_left_ext.fits_in_bounds(&dual_monitors));
        assert!(!on_left_ext.fits_in_bounds(&laptop_only));

        // Titlebar pushed above visible work area must be rejected even if body overlaps
        let titlebar_above_screen = WindowState {
            width: 1280,
            height: 820,
            x: 100,
            y: -260,
            maximized: false,
        };
        assert!(!titlebar_above_screen.fits_in_bounds(&laptop_only));

        // Titlebar buried below bottom edge must be rejected
        let titlebar_below_screen = WindowState {
            width: 1280,
            height: 820,
            x: 100,
            y: 1000,
            maximized: false,
        };
        assert!(!titlebar_below_screen.fits_in_bounds(&laptop_only));

        // Center pushed outside screen (only small corner overlaps) must be rejected
        let offscreen_center = WindowState {
            width: 1280,
            height: 820,
            x: 1500,
            y: 80,
            maximized: false,
        };
        assert!(!offscreen_center.fits_in_bounds(&laptop_only));

        // Undersized and oversized windows must be rejected
        let too_small = WindowState {
            width: 500,
            height: 400,
            x: 100,
            y: 80,
            maximized: false,
        };
        assert!(!too_small.fits_in_bounds(&laptop_only));

        let too_large = WindowState {
            width: MAX_WINDOW_WIDTH + 1,
            height: 900,
            x: 0,
            y: 25,
            maximized: false,
        };
        assert!(!too_large.fits_in_bounds(&laptop_only));

        // Empty or degenerate monitor list must safely reject
        assert!(!on_primary.fits_in_bounds(&[]));
        assert!(!on_primary.fits_in_bounds(&[(0, 0, 0, 0)]));
    }

    #[test]
    fn window_state_load_handles_corrupted_oversized_and_round_trip() {
        let base = std::env::temp_dir().join(format!(
            "hiyori-winstate-load-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).unwrap();
        let path = base.join("window-state.json");

        // Missing file -> None
        assert!(load_window_state(&path).is_none());

        // Corrupted JSON -> None
        fs::write(&path, b"{not-valid-json").unwrap();
        assert!(load_window_state(&path).is_none());

        // Out-of-range size in valid JSON -> None
        fs::write(
            &path,
            br#"{"width":999999,"height":800,"x":100,"y":100,"maximized":false}"#,
        )
        .unwrap();
        assert!(load_window_state(&path).is_none());

        // Oversized file -> None
        fs::write(&path, vec![b' '; (MAX_WINDOW_STATE_BYTES as usize) + 64]).unwrap();
        assert!(load_window_state(&path).is_none());

        // Valid round-trip via atomic writer
        let saved = WindowState {
            width: 1360,
            height: 860,
            x: 120,
            y: 64,
            maximized: true,
        };
        write_window_state_to_path(&saved, &path).unwrap();
        assert_eq!(load_window_state(&path), Some(saved));
        assert!(!path.with_extension("json.tmp").exists());

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn window_state_debouncer_coalesces_and_flushes_immediately() {
        let base = std::env::temp_dir().join(format!(
            "hiyori-winstate-debounce-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).unwrap();
        let path = base.join("window-state.json");

        let debouncer = WindowStateDebouncer::new(path.clone(), Duration::from_millis(80));
        let s1 = WindowState {
            width: 1100,
            height: 700,
            x: 40,
            y: 50,
            maximized: false,
        };
        let s2 = WindowState {
            width: 1280,
            height: 820,
            x: 140,
            y: 90,
            maximized: false,
        };

        // Schedule rapid burst: nothing written synchronously yet; final state persisted after debounce
        debouncer.schedule(s1);
        debouncer.schedule(s2.clone());
        assert!(load_window_state(&path).is_none());

        thread::sleep(Duration::from_millis(180));
        assert_eq!(load_window_state(&path), Some(s2));

        // Immediate flush on close persists latest geometry without waiting for debounce
        let s3 = WindowState {
            width: 1440,
            height: 900,
            x: 80,
            y: 60,
            maximized: true,
        };
        debouncer.flush_now(Some(s3.clone()));
        assert_eq!(load_window_state(&path), Some(s3));

        debouncer.shutdown();
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn window_state_debouncer_flushes_pending_promptly_on_focus_loss() {
        let base = std::env::temp_dir().join(format!(
            "hiyori-winstate-focus-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).unwrap();
        let path = base.join("window-state.json");

        // Long debounce window (10s) proves flush_pending_async accelerates persistence
        let debouncer = WindowStateDebouncer::new(path.clone(), Duration::from_secs(10));

        // Focus loss with nothing pending must remain a no-op (no file created)
        debouncer.flush_pending_async();
        thread::sleep(Duration::from_millis(30));
        assert!(load_window_state(&path).is_none());

        let moved = WindowState {
            width: 1320,
            height: 840,
            x: 160,
            y: 72,
            maximized: false,
        };
        debouncer.schedule(moved.clone());
        assert!(load_window_state(&path).is_none());

        debouncer.flush_pending_async();
        let deadline = Instant::now() + Duration::from_secs(2);
        while load_window_state(&path).as_ref() != Some(&moved) && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(15));
        }
        assert_eq!(load_window_state(&path), Some(moved));

        debouncer.shutdown();
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn native_menu_ids_map_to_expected_frontend_actions() {
        assert_eq!(menu_id_to_action("menu-lookup"), Some("lookup"));
        assert_eq!(menu_id_to_action("menu-dojo"), Some("dojo"));
        assert_eq!(menu_id_to_action("menu-kana-lab"), Some("kana-lab"));
        assert_eq!(menu_id_to_action("menu-backup"), Some("backup"));
        assert_eq!(menu_id_to_action("menu-keys"), Some("keys"));
        assert_eq!(menu_id_to_action("menu-toggle-ruby"), Some("toggle-ruby"));
        assert_eq!(menu_id_to_action("menu-unknown"), None);
    }

    #[test]
    fn validate_external_url_enforces_http_https_allowlist() {
        assert_eq!(
            validate_external_url("https://www.irodori.jpf.go.jp/assets/data/starter/pdf/X_L01.pdf")
                .unwrap(),
            "https://www.irodori.jpf.go.jp/assets/data/starter/pdf/X_L01.pdf"
        );
        assert_eq!(
            validate_external_url("HTTPS://github.com/litagin02/Style-Bert-VITS2?tab=readme#top")
                .unwrap(),
            "https://github.com/litagin02/Style-Bert-VITS2?tab=readme#top"
        );
        assert_eq!(
            validate_external_url("http://example.com:8080/a?x=1&y=2").unwrap(),
            "http://example.com:8080/a?x=1&y=2"
        );
        assert_eq!(
            validate_external_url("https://[2001:db8::1]:8443/path").unwrap(),
            "https://[2001:db8::1]:8443/path"
        );

        // Dangerous schemes, spoofing colons, and command-injection attempts must be rejected
        for bad in [
            "",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "data:text/html,<script>alert(1)</script>",
            "vbscript:msgbox(1)",
            "tauri://localhost",
            "ftp://example.com/file",
            "https://",
            "https://0.0.0.0/",
            "https://[::]/",
            "https://evil.com:80:443/",
            "https://foo:bar.example.com/",
            "https://trusted.com@evil.com/",
            "https://example.com/a;rm -rf /",
            "https://example.com/a|calc",
            "https://example.com/a^calc",
            "https://example.com/a\"b",
            "https://example.com/a\nb",
            "https://example.com:0/test",
            "https://example.com:99999/test",
        ] {
            assert!(
                validate_external_url(bad).is_err(),
                "must reject unsafe URL: {}",
                bad
            );
        }

        let oversized = format!("https://example.com/{}", "a".repeat(MAX_EXTERNAL_URL_BYTES));
        assert!(validate_external_url(&oversized).is_err());
    }

    #[test]
    fn validate_external_url_rejects_unicode_control_invisible_and_bidi() {
        for bad in [
            "https://example.com/\u{202E}fdp.exe",
            "https://example.com/\u{2066}spoof\u{2069}",
            "https://example.com/\u{200B}hidden",
            "https://example.com/\u{FEFF}bom",
            "https://example.com/\u{0085}nel",
            "https://example.com/\u{061C}alm",
            "https://example.com/a\u{00A0}b",
        ] {
            assert!(
                validate_external_url(bad).is_err(),
                "must reject Unicode control/invisible/Bidi URL: {:?}",
                bad
            );
        }
    }
}
