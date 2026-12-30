#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use notify::{RecursiveMode, Watcher};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc,
    },
    time::Duration,
};
use tauri::{Emitter, Manager, State};
const FILES: [&str; 4] = [
    "GameState.json",
    "CollectionState.json",
    "AnalyticState.json",
    "ShopClientState.json",
];
#[derive(Default)]
struct Session(Arc<AtomicU64>);
fn default_path() -> Option<PathBuf> {
    let base = if cfg!(target_os = "windows") {
        std::env::var_os("LOCALAPPDATA").map(|s| PathBuf::from(s).with_file_name("LocalLow"))
    } else {
        dirs::home_dir().map(|p| p.join("Library/Application Support"))
    };
    base.map(|b| b.join("Second Dinner/SNAP/Standalone/States/nvprod"))
}
fn snapshot(path: &Path) -> serde_json::Value {
    let mut map = serde_json::Map::new();
    for file in FILES {
        let p = path.join(file);
        if !p
            .symlink_metadata()
            .is_ok_and(|m| m.is_file() && m.len() <= 32 * 1024 * 1024)
        {
            continue;
        }
        if let Ok(f) = fs::File::open(&p) {
            if let Ok(value) =
                serde_json::from_reader::<_, serde_json::Value>(f.take(32 * 1024 * 1024))
            {
                map.insert(file.into(), value);
            }
        }
    }
    serde_json::Value::Object(map)
}
#[tauri::command]
async fn watch(
    app: tauri::AppHandle,
    session: State<'_, Session>,
    pick: bool,
) -> Result<String, String> {
    let path = if pick {
        rfd::AsyncFileDialog::new()
            .set_title("Choose the nvprod folder")
            .pick_folder()
            .await
            .map(|p| p.path().to_path_buf())
    } else {
        default_path()
    };
    let path = path
        .filter(|p| p.is_dir())
        .ok_or("Choose the nvprod folder to start tracking.")?;
    let generation = session.0.clone();
    let id = generation.fetch_add(1, Ordering::SeqCst) + 1;
    std::thread::spawn(move || {
        let (tx, rx) = std::sync::mpsc::channel();
        let keep_alive = tx.clone();
        let mut watcher =
            notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
                if event.is_ok_and(|e| {
                    !matches!(e.kind, notify::EventKind::Access(_))
                        && e.paths.iter().any(|p| FILES.iter().any(|f| p.ends_with(f)))
                }) {
                    let _ = tx.send(());
                }
            })
            .ok();
        if let Some(w) = watcher.as_mut() {
            let _ = w.watch(&path, RecursiveMode::NonRecursive);
        }
        let mut previous = None;
        while generation.load(Ordering::SeqCst) == id {
            let stamp = FILES.map(|f| {
                fs::symlink_metadata(path.join(f))
                    .ok()
                    .and_then(|m| m.modified().ok().map(|t| (t, m.len())))
            });
            if previous != Some(stamp) {
                let files = snapshot(&path);
                if generation.load(Ordering::SeqCst) != id {
                    break;
                }
                let _ = app.emit_to("main", "state-files", files);
                previous = Some(stamp);
            }
            if rx.recv_timeout(Duration::from_secs(5)).is_ok() {
                std::thread::sleep(Duration::from_millis(90));
                while rx.try_recv().is_ok() {}
                previous = None;
            }
        }
        drop(keep_alive);
    });
    Ok("Watching local state".into())
}
#[tauri::command]
fn overlay(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    let win = app.get_webview_window("main").ok_or("Window unavailable")?;
    win.set_always_on_top(enabled).map_err(|e| e.to_string())?;
    let (w, h) = if enabled { (360., 540.) } else { (1050., 760.) };
    win.set_size(tauri::LogicalSize::new(w, h))
        .map_err(|e| e.to_string())
}
fn main() {
    tauri::Builder::default()
        .manage(Session::default())
        .invoke_handler(tauri::generate_handler![watch, overlay])
        .run(tauri::generate_context!())
        .expect("Desktop failed to start");
}
