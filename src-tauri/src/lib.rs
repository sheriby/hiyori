mod audio;
mod lan_sync;
mod lexicon;

use audio::AudioServer;
use lan_sync::{LanMergeResponse, LanSyncState, LanSyncStatus};
use lexicon::LexiconState;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::fs;
use std::net::Ipv6Addr;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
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
    fn fits_in_bounds(&self, monitors: &[(i32, i32, u32, u32)]) -> bool {
        if self.width < MIN_WINDOW_WIDTH || self.height < MIN_WINDOW_HEIGHT {
            return false;
        }
        let win_right = i64::from(self.x) + i64::from(self.width);
        let win_bottom = i64::from(self.y) + i64::from(self.height);
        monitors.iter().any(|&(mx, my, mw, mh)| {
            let mon_right = i64::from(mx) + i64::from(mw);
            let mon_bottom = i64::from(my) + i64::from(mh);
            let overlap_w = win_right.min(mon_right) - i64::from(self.x).max(i64::from(mx));
            let overlap_h = win_bottom.min(mon_bottom) - i64::from(self.y).max(i64::from(my));
            overlap_w >= 200 && overlap_h >= 160
        })
    }
}

fn window_state_file(app_data_dir: Option<&Path>) -> Option<PathBuf> {
    app_data_dir.map(|d| d.join("window-state.json"))
}

fn load_window_state(path: &Path) -> Option<WindowState> {
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str::<WindowState>(&raw).ok()
}

fn save_window_state(window: &WebviewWindow, path: &Path) {
    if window.is_minimized().unwrap_or(false) {
        return;
    }
    let maximized = window.is_maximized().unwrap_or(false);
    let Ok(size) = window.inner_size() else {
        return;
    };
    let Ok(pos) = window.outer_position() else {
        return;
    };
    if size.width < MIN_WINDOW_WIDTH || size.height < MIN_WINDOW_HEIGHT {
        return;
    }
    let state = WindowState {
        width: size.width,
        height: size.height,
        x: pos.x,
        y: pos.y,
        maximized,
    };
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(bytes) = serde_json::to_vec(&state) {
        let tmp = path.with_extension("json.tmp");
        if fs::write(&tmp, bytes).is_ok() && fs::rename(&tmp, path).is_err() {
            let _ = fs::remove_file(path);
            let _ = fs::rename(&tmp, path);
        }
    }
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
            let p = m.position();
            let s = m.size();
            (p.x, p.y, s.width, s.height)
        })
        .collect();
    if !monitors.is_empty() && !state.fits_in_bounds(&monitors) {
        return;
    }
    let _ = window.set_size(PhysicalSize::new(
        state.width.max(MIN_WINDOW_WIDTH),
        state.height.max(MIN_WINDOW_HEIGHT),
    ));
    let _ = window.set_position(PhysicalPosition::new(state.x, state.y));
    if state.maximized {
        let _ = window.maximize();
    }
}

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
    if trimmed.ends_with(".json") {
        trimmed.to_string()
    } else {
        format!("{}.json", trimmed)
    }
}

fn unique_export_path(dir: &Path, filename: &str) -> PathBuf {
    let candidate = dir.join(filename);
    if !candidate.exists() {
        return candidate;
    }
    let stem = filename.strip_suffix(".json").unwrap_or(filename);
    for idx in 1..=999u32 {
        let next = dir.join(format!("{}-{}.json", stem, idx));
        if !next.exists() {
            return next;
        }
    }
    dir.join(format!("{}-{}.json", stem, std::process::id()))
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
    let tmp = target.with_extension("json.tmp");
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
                let lookup_item = MenuItem::with_id(
                    handle,
                    "menu-lookup",
                    "日中查词",
                    true,
                    Some("CmdOrCtrl+K"),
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
                    &[&lookup_item, &backup_item, &keys_item],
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
                let menu =
                    Menu::with_items(handle, &[&app_menu, &edit_menu, &study_menu, &window_menu])?;
                app.set_menu(menu)?;
                app.on_menu_event(|app_handle, event| {
                    let action = match event.id().as_ref() {
                        "menu-lookup" => Some("lookup"),
                        "menu-backup" => Some("backup"),
                        "menu-keys" => Some("keys"),
                        _ => None,
                    };
                    if let Some(act) = action {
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

            if let Some(main_win) = app.get_webview_window("main") {
                let state_path = window_state_file(app_data_dir.as_deref());
                if let Some(ref path) = state_path {
                    restore_window_state(&main_win, path);
                }
                let win_handle = main_win.clone();
                let quitting_win = Arc::clone(&quitting_setup);
                main_win.on_window_event(move |event| match event {
                    WindowEvent::Resized(_) | WindowEvent::Moved(_) => {
                        if let Some(ref path) = state_path {
                            save_window_state(&win_handle, path);
                        }
                    }
                    WindowEvent::CloseRequested { api, .. } => {
                        if let Some(ref path) = state_path {
                            save_window_state(&win_handle, path);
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
            sanitize_export_filename("../../etc/passwd"),
            "passwd.json"
        );
        assert_eq!(
            sanitize_export_filename("...hidden"),
            "hidden.json"
        );
        assert_eq!(sanitize_export_filename(""), "hiyori-progress.json");
        assert_eq!(sanitize_export_filename("../../../"), "hiyori-progress.json");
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

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn window_state_bounds_validation() {
        let monitors = vec![(0, 0, 1920, 1080)];
        let good = WindowState {
            width: 1280,
            height: 820,
            x: 100,
            y: 80,
            maximized: false,
        };
        assert!(good.fits_in_bounds(&monitors));

        let offscreen = WindowState {
            width: 1280,
            height: 820,
            x: 3200,
            y: 80,
            maximized: false,
        };
        assert!(!offscreen.fits_in_bounds(&monitors));

        let too_small = WindowState {
            width: 500,
            height: 400,
            x: 100,
            y: 80,
            maximized: false,
        };
        assert!(!too_small.fits_in_bounds(&monitors));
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
