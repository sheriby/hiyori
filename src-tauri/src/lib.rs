mod audio;
mod lan_sync;
mod lexicon;

use audio::AudioServer;
use lan_sync::{LanMergeResponse, LanSyncState, LanSyncStatus};
use lexicon::LexiconState;
use serde::Serialize;
use serde_json::{Map, Value};
use tauri::menu::{Menu, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager, RunEvent, State};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopConfig {
    audio_base_url: String,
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
fn lan_sync_status(sync: State<'_, LanSyncState>, since: Option<u64>) -> LanSyncStatus {
    sync.status(since)
}

#[tauri::command]
fn lan_sync_start(
    app: AppHandle,
    sync: State<'_, LanSyncState>,
    progress_raw: String,
    study_times: Value,
) -> Result<LanSyncStatus, String> {
    sync.start(Some(app), progress_raw, study_times)
}

#[tauri::command]
fn lan_sync_stop(sync: State<'_, LanSyncState>) -> LanSyncStatus {
    sync.stop()
}

#[tauri::command]
fn lan_sync_merge_response(sync: State<'_, LanSyncState>, response: LanMergeResponse) {
    sync.respond_merge(response);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .setup(|app| {
            #[cfg(target_os = "macos")]
            {
                let handle = app.handle();
                let app_menu = Submenu::with_items(
                    handle,
                    "Hiyori",
                    true,
                    &[
                        &PredefinedMenuItem::about(handle, None, None)?,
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
                let window_menu = Submenu::with_items(
                    handle,
                    "窗口",
                    true,
                    &[
                        &PredefinedMenuItem::minimize(handle, None)?,
                        &PredefinedMenuItem::maximize(handle, None)?,
                        &PredefinedMenuItem::close_window(handle, None)?,
                    ],
                )?;
                let menu = Menu::with_items(handle, &[&app_menu, &edit_menu, &window_menu])?;
                app.set_menu(menu)?;
            }

            let resource_dir = app.path().resource_dir().ok();
            let app_data_dir = app.path().app_data_dir().ok();
            let cache_dir = app
                .path()
                .app_cache_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("hiyori-cache"));

            let audio_server = AudioServer::start(resource_dir.clone(), app_data_dir)?;
            let lexicon_state = LexiconState::new(resource_dir, cache_dir);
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
        ])
        .build(tauri::generate_context!())
        .expect("error while building Hiyori desktop app");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            if let Some(sync) = handle.try_state::<LanSyncState>() {
                sync.stop();
            }
            if let Some(audio) = handle.try_state::<AudioServer>() {
                audio.stop();
            }
        }
    });
}
